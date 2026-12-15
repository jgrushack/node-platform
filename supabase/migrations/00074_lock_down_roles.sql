-- Close privilege-escalation holes found in the 2026-12-14 auth audit.
--
-- 1. "Users can update own profile" (auth.uid() = id) has no column limits,
--    so any signed-in member could PATCH their own row to role='super_admin'
--    or is_committee_member=true (which makes is_admin() true) using the
--    public anon key. Committee members could do the same to anyone through
--    "Admins can update all profiles".
-- 2. Anyone could insert an application already marked 'approved' and
--    linked to a profile; the auth callback seeds a profile from an
--    approved application.
-- 3. create_profile_from_application (SECURITY DEFINER) was executable by
--    anon and authenticated, so anyone could create a profile row for any
--    user id. Only the server (service role) calls it.
--
-- The guards apply only to requests made as anon/authenticated (the browser
-- and the user-session server client). The service role (createAdminClient)
-- and direct database sessions are unaffected.

-- ── profiles ────────────────────────────────────────────────────────────
create or replace function public.guard_profile_privileges()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.role := 'member';
    new.is_committee_member := false;
    return new;
  end if;

  if new.role is distinct from old.role and not public.is_super_admin() then
    raise exception 'Only a super admin can change roles'
      using errcode = '42501';
  end if;

  if new.is_committee_member is distinct from old.is_committee_member
     and not public.is_admin() then
    raise exception 'Only an admin can change committee membership'
      using errcode = '42501';
  end if;

  if new.email is distinct from old.email and not public.is_admin() then
    raise exception 'Only an admin can change a profile email'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_guard_privileges on public.profiles;
create trigger profiles_guard_privileges
  before insert or update on public.profiles
  for each row execute function public.guard_profile_privileges();

-- ── applications ────────────────────────────────────────────────────────
create or replace function public.guard_application_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') and not public.is_admin() then
    new.status := 'pending';
    new.profile_id := null;
    new.reviewed_by := null;
  end if;
  return new;
end;
$$;

drop trigger if exists applications_guard_insert on public.applications;
create trigger applications_guard_insert
  before insert on public.applications
  for each row execute function public.guard_application_insert();

-- ── registrations ───────────────────────────────────────────────────────
-- 2026 attendance is settled (decided 2026-12-14): members may no longer
-- create a registration or change its status. They can still update their
-- own logistics (ticket, car pass, arrival dates, prebuild RSVP, ready_at).
-- Admins (is_admin) and the server's service role are unaffected.
create or replace function public.guard_registration_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('anon', 'authenticated') or public.is_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    raise exception 'Only an admin can create a registration'
      using errcode = '42501';
  end if;

  if new.status is distinct from old.status
     or new.profile_id is distinct from old.profile_id
     or new.camp_year_id is distinct from old.camp_year_id then
    raise exception 'Only an admin can change a registration status'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists registrations_guard_status on public.registrations;
create trigger registrations_guard_status
  before insert or update on public.registrations
  for each row execute function public.guard_registration_status();

revoke execute on function public.guard_registration_status() from public, anon, authenticated;

-- ── functions ───────────────────────────────────────────────────────────
revoke execute on function public.create_profile_from_application(
  uuid, text, text, text, text, text, text
) from public, anon, authenticated;
grant execute on function public.create_profile_from_application(
  uuid, text, text, text, text, text, text
) to service_role;

revoke execute on function public.guard_profile_privileges() from public, anon, authenticated;
revoke execute on function public.guard_application_insert() from public, anon, authenticated;

-- Advisor: function_search_path_mutable.
alter function public.handle_updated_at() set search_path = '';
