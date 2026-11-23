-- Rename the gift exchange to "Nodes Getting" (matches the promo).
-- Internal table/function names stay secret_santa_*; only user-facing strings change.
-- The draw now records "Nodes Getting <year>" for the participation badge.

create or replace function public.save_secret_santa_signup(p_year int, p_wishlist text, p_sizes text, p_ship_name text, p_ship_address text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Please sign in.' using errcode = 'P0001'; end if;
  perform 1 from public.secret_santa_rounds where year = p_year and status = 'open' for update;
  if not found then raise exception 'Nodes Getting signups are closed.' using errcode = 'P0001'; end if;
  if public.secret_santa_name(v_uid) is null then
    raise exception 'Add your first and last name to your profile first, so whoever gifts you knows who you are.' using errcode = 'P0001';
  end if;
  insert into public.secret_santa_signups (year, profile_id, wishlist, sizes, ship_name, ship_address)
  values (p_year, v_uid, trim(p_wishlist), trim(p_sizes), trim(p_ship_name), trim(p_ship_address))
  on conflict (year, profile_id) do update
    set wishlist = excluded.wishlist, sizes = excluded.sizes, ship_name = excluded.ship_name,
        ship_address = excluded.ship_address, updated_at = now();
end;
$$;

create or replace function public.update_secret_santa_details(p_year int, p_wishlist text, p_sizes text, p_ship_name text, p_ship_address text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Please sign in.' using errcode = 'P0001'; end if;
  update public.secret_santa_signups
     set wishlist = trim(p_wishlist), sizes = trim(p_sizes), ship_name = trim(p_ship_name),
         ship_address = trim(p_ship_address), updated_at = now()
   where year = p_year and profile_id = auth.uid();
  if not found then raise exception 'You are not signed up for Nodes Getting.' using errcode = 'P0001'; end if;
end;
$$;

create or replace function public.set_secret_santa_shipped(p_year int, p_shipped boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.secret_santa_assignments set shipped_at = case when p_shipped then coalesce(shipped_at, now()) end
   where year = p_year and giver_id = auth.uid();
  if not found then raise exception 'You do not have a Nodes Getting match yet.' using errcode = 'P0001'; end if;
end;
$$;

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
  update public.profiles p set node_events_attended = coalesce(p.node_events_attended, '{}') || array['Nodes Getting ' || p_year]
   where p.id in (select giver from pg_temp._pairs)
     and not (('Nodes Getting ' || p_year) = any(coalesce(p.node_events_attended, '{}')));
end;
$$;

update public.node_events
   set title = 'Nodes Getting: signups close & matches go out',
       description = 'Last day to join Nodes Getting, NODE''s playa gift exchange. Matches go out by email today. Small gifts. Big playa love.'
 where title = 'Secret Santa Starts' and event_date = '2026-12-15';
