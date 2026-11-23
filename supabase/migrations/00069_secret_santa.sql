-- NODE Secret Santa (mail exchange).
--
-- Privacy model: every table denies direct access to anon/authenticated. All
-- reads and writes go through SECURITY DEFINER RPCs below.
--   * A member sees their own signup, and — after the draw — the one person they
--     are giving to (name, wishlist, sizes, shipping address).
--   * Admins see who has signed up (names only) and manage no-match pairs.
--     Admins never see who drew whom, nor anyone's address/wishlist.
--   * The pairing itself is computed in the app (src/lib/secret-santa/match.ts)
--     from shared NODE history, then validated and stored by save_secret_santa_draw.

create table public.secret_santa_rounds (
  year int primary key,
  signup_deadline date not null,
  budget_dollars int not null,
  status text not null default 'open' check (status in ('open', 'drawn', 'closed')),
  drawn_at timestamptz
);

create table public.secret_santa_signups (
  year int not null references public.secret_santa_rounds(year) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  wishlist text not null default '' check (char_length(wishlist) <= 2000),
  sizes text not null default '' check (char_length(sizes) <= 500),
  ship_name text not null check (char_length(ship_name) between 1 and 150),
  ship_address text not null check (char_length(ship_address) between 5 and 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (year, profile_id)
);

create table public.secret_santa_exclusions (
  year int not null references public.secret_santa_rounds(year) on delete cascade,
  member_a uuid not null references public.profiles(id) on delete cascade,
  member_b uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (year, member_a, member_b),
  check (member_a < member_b)
);

create table public.secret_santa_assignments (
  year int not null references public.secret_santa_rounds(year) on delete cascade,
  giver_id uuid not null references public.profiles(id) on delete cascade,
  receiver_id uuid not null references public.profiles(id) on delete cascade,
  shipped_at timestamptz,
  received_at timestamptz,
  primary key (year, giver_id),
  unique (year, receiver_id),
  check (giver_id <> receiver_id)
);

alter table public.secret_santa_rounds enable row level security;
alter table public.secret_santa_signups enable row level security;
alter table public.secret_santa_exclusions enable row level security;
alter table public.secret_santa_assignments enable row level security;
revoke all on public.secret_santa_rounds, public.secret_santa_signups, public.secret_santa_exclusions, public.secret_santa_assignments from anon, authenticated;

insert into public.secret_santa_rounds (year, signup_deadline, budget_dollars) values (2026, '2026-12-15', 50);

-- Display name helper (live profile name, never a stale snapshot).
create or replace function public.secret_santa_name(p_id uuid)
returns text language sql stable security definer set search_path = '' as $$
  select nullif(trim(concat_ws(' ', first_name, last_name)), '') from public.profiles where id = p_id;
$$;
revoke all on function public.secret_santa_name(uuid) from public, anon, authenticated;

-- ── Member view ────────────────────────────────────────────────────────────
create or replace function public.get_secret_santa(p_year int)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_admin boolean := public.is_admin();
  v_round public.secret_santa_rounds;
  v_give public.secret_santa_assignments;
  v_get public.secret_santa_assignments;
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = 'P0001'; end if;
  select * into v_round from public.secret_santa_rounds where year = p_year;
  if not found then return null; end if;
  select * into v_give from public.secret_santa_assignments where year = p_year and giver_id = v_uid;
  select * into v_get from public.secret_santa_assignments where year = p_year and receiver_id = v_uid;

  return jsonb_build_object(
    'round', jsonb_build_object('year', v_round.year, 'signupDeadline', v_round.signup_deadline, 'budgetDollars', v_round.budget_dollars, 'status', v_round.status, 'drawnAt', v_round.drawn_at),
    'isAdmin', v_admin,
    'myName', public.secret_santa_name(v_uid),
    'signupCount', (select count(*) from public.secret_santa_signups where year = p_year),
    'mine', (select jsonb_build_object('wishlist', s.wishlist, 'sizes', s.sizes, 'shipName', s.ship_name, 'shipAddress', s.ship_address)
             from public.secret_santa_signups s where s.year = p_year and s.profile_id = v_uid),
    'giving', case when v_give.giver_id is null then null else (
      select jsonb_build_object(
        'name', public.secret_santa_name(p.id), 'playaName', p.playa_name, 'avatarUrl', p.avatar_url,
        'wishlist', s.wishlist, 'sizes', s.sizes, 'shipName', s.ship_name, 'shipAddress', s.ship_address,
        'shippedAt', v_give.shipped_at, 'receivedAt', v_give.received_at)
      from public.profiles p join public.secret_santa_signups s on s.profile_id = p.id and s.year = p_year
      where p.id = v_give.receiver_id) end,
    'receiving', case when v_get.receiver_id is null then null else
      jsonb_build_object('shippedAt', v_get.shipped_at, 'receivedAt', v_get.received_at) end,
    'admin', case when not v_admin then null else jsonb_build_object(
      'participants', coalesce((select jsonb_agg(jsonb_build_object('id', s.profile_id, 'name', coalesce(public.secret_santa_name(s.profile_id), 'Unnamed member')) order by public.secret_santa_name(s.profile_id))
                                from public.secret_santa_signups s where s.year = p_year), '[]'::jsonb),
      'exclusions', coalesce((select jsonb_agg(jsonb_build_object('a', e.member_a, 'b', e.member_b, 'aName', public.secret_santa_name(e.member_a), 'bName', public.secret_santa_name(e.member_b)) order by e.created_at)
                              from public.secret_santa_exclusions e where e.year = p_year), '[]'::jsonb),
      'shippedCount', (select count(*) from public.secret_santa_assignments a where a.year = p_year and a.shipped_at is not null),
      'receivedCount', (select count(*) from public.secret_santa_assignments a where a.year = p_year and a.received_at is not null)
    ) end
  );
end;
$$;

-- ── Signup ─────────────────────────────────────────────────────────────────
create or replace function public.save_secret_santa_signup(p_year int, p_wishlist text, p_sizes text, p_ship_name text, p_ship_address text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = 'P0001'; end if;
  perform 1 from public.secret_santa_rounds where year = p_year and status = 'open' for update;
  if not found then raise exception 'Secret Santa signups are closed.' using errcode = 'P0001'; end if;
  if public.secret_santa_name(v_uid) is null then
    raise exception 'Add your first and last name to your profile first, so your Santa knows who you are.' using errcode = 'P0001';
  end if;
  insert into public.secret_santa_signups (year, profile_id, wishlist, sizes, ship_name, ship_address)
  values (p_year, v_uid, trim(p_wishlist), trim(p_sizes), trim(p_ship_name), trim(p_ship_address))
  on conflict (year, profile_id) do update
    set wishlist = excluded.wishlist, sizes = excluded.sizes, ship_name = excluded.ship_name,
        ship_address = excluded.ship_address, updated_at = now();
end;
$$;

-- Wishlist/sizes/address stay editable after the draw (people move, change their minds).
create or replace function public.update_secret_santa_details(p_year int, p_wishlist text, p_sizes text, p_ship_name text, p_ship_address text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Please sign in.' using errcode = 'P0001'; end if;
  update public.secret_santa_signups
     set wishlist = trim(p_wishlist), sizes = trim(p_sizes), ship_name = trim(p_ship_name),
         ship_address = trim(p_ship_address), updated_at = now()
   where year = p_year and profile_id = auth.uid();
  if not found then raise exception 'You are not signed up for Secret Santa.' using errcode = 'P0001'; end if;
end;
$$;

create or replace function public.withdraw_secret_santa_signup(p_year int)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Please sign in.' using errcode = 'P0001'; end if;
  perform 1 from public.secret_santa_rounds where year = p_year and status = 'open' for update;
  if not found then raise exception 'Matches are already out — message camp@node.family if you need to drop out.' using errcode = 'P0001'; end if;
  delete from public.secret_santa_signups where year = p_year and profile_id = auth.uid();
end;
$$;

-- ── Gift status ────────────────────────────────────────────────────────────
create or replace function public.set_secret_santa_shipped(p_year int, p_shipped boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.secret_santa_assignments set shipped_at = case when p_shipped then coalesce(shipped_at, now()) end
   where year = p_year and giver_id = auth.uid();
  if not found then raise exception 'You do not have a Secret Santa match.' using errcode = 'P0001'; end if;
end;
$$;

create or replace function public.set_secret_santa_received(p_year int, p_received boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.secret_santa_assignments set received_at = case when p_received then coalesce(received_at, now()) end
   where year = p_year and receiver_id = auth.uid();
  if not found then raise exception 'Nobody is assigned to you yet.' using errcode = 'P0001'; end if;
end;
$$;

-- ── Admin: no-match pairs ──────────────────────────────────────────────────
create or replace function public.set_secret_santa_exclusion(p_year int, p_a uuid, p_b uuid, p_excluded boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Only admins can manage no-match pairs.' using errcode = 'P0001'; end if;
  if p_a = p_b then raise exception 'Choose two different people.' using errcode = 'P0001'; end if;
  perform 1 from public.secret_santa_rounds where year = p_year and status = 'open' for update;
  if not found then raise exception 'The draw has already happened.' using errcode = 'P0001'; end if;
  if p_excluded then
    insert into public.secret_santa_exclusions (year, member_a, member_b)
    values (p_year, least(p_a, p_b), greatest(p_a, p_b)) on conflict do nothing;
  else
    delete from public.secret_santa_exclusions where year = p_year and member_a = least(p_a, p_b) and member_b = greatest(p_a, p_b);
  end if;
end;
$$;

-- ── Admin: draw ────────────────────────────────────────────────────────────
-- Input for the matcher: participants with their confirmed NODE years and
-- build/strike history, plus no-match pairs. No addresses or wishlists.
create or replace function public.get_secret_santa_draw_input(p_year int)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Only admins can run the draw.' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'participants', coalesce((select jsonb_agg(jsonb_build_object(
        'id', s.profile_id,
        'firstName', p.first_name,
        'name', public.secret_santa_name(s.profile_id),
        'email', p.email,
        'years', coalesce((select jsonb_agg(cy.year) from public.registrations r join public.camp_years cy on cy.id = r.camp_year_id
                           where r.profile_id = s.profile_id and r.status = 'confirmed'), '[]'::jsonb),
        'events', to_jsonb(coalesce(p.node_events_attended, '{}'))))
      from public.secret_santa_signups s join public.profiles p on p.id = s.profile_id where s.year = p_year), '[]'::jsonb),
    'exclusions', coalesce((select jsonb_agg(jsonb_build_array(member_a, member_b)) from public.secret_santa_exclusions where year = p_year), '[]'::jsonb)
  );
end;
$$;

-- Validates and stores a full draw atomically. p_pairs: [{"giver": uuid, "receiver": uuid}, ...]
create or replace function public.save_secret_santa_draw(p_year int, p_pairs jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v_n int;
begin
  if not public.is_admin() then raise exception 'Only admins can run the draw.' using errcode = 'P0001'; end if;
  perform 1 from public.secret_santa_rounds where year = p_year and status = 'open' for update;
  if not found then raise exception 'The draw has already happened.' using errcode = 'P0001'; end if;
  select count(*) into v_n from public.secret_santa_signups where year = p_year;
  if v_n < 3 then raise exception 'Need at least 3 people signed up to draw.' using errcode = 'P0001'; end if;

  create temp table pg_temp._pairs on commit drop as
    select (e->>'giver')::uuid giver, (e->>'receiver')::uuid receiver from jsonb_array_elements(p_pairs) e;

  if (select count(*) from pg_temp._pairs) <> v_n
     or (select count(distinct giver) from pg_temp._pairs) <> v_n
     or (select count(distinct receiver) from pg_temp._pairs) <> v_n
     or exists (select 1 from pg_temp._pairs where giver = receiver)
     or exists (select 1 from pg_temp._pairs x where not exists (select 1 from public.secret_santa_signups s where s.year = p_year and s.profile_id = x.giver))
     or exists (select 1 from pg_temp._pairs x where not exists (select 1 from public.secret_santa_signups s where s.year = p_year and s.profile_id = x.receiver))
  then
    raise exception 'The draw no longer matches the signup list. Reload and try again.' using errcode = 'P0001';
  end if;
  if exists (select 1 from pg_temp._pairs x join public.secret_santa_exclusions e on e.year = p_year
             and e.member_a = least(x.giver, x.receiver) and e.member_b = greatest(x.giver, x.receiver)) then
    raise exception 'The draw broke a no-match pair. Reload and try again.' using errcode = 'P0001';
  end if;

  insert into public.secret_santa_assignments (year, giver_id, receiver_id) select p_year, giver, receiver from pg_temp._pairs;
  update public.secret_santa_rounds set status = 'drawn', drawn_at = now() where year = p_year;

  -- Participation badge.
  update public.profiles p set node_events_attended = coalesce(p.node_events_attended, '{}') || array['Secret Santa ' || p_year]
   where p.id in (select giver from pg_temp._pairs)
     and not (('Secret Santa ' || p_year) = any(coalesce(p.node_events_attended, '{}')));
end;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'get_secret_santa(int)', 'save_secret_santa_signup(int,text,text,text,text)', 'update_secret_santa_details(int,text,text,text,text)',
    'withdraw_secret_santa_signup(int)', 'set_secret_santa_shipped(int,boolean)', 'set_secret_santa_received(int,boolean)',
    'set_secret_santa_exclusion(int,uuid,uuid,boolean)', 'get_secret_santa_draw_input(int)', 'save_secret_santa_draw(int,jsonb)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
