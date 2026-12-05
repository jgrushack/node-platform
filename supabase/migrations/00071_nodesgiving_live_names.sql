-- Nodesgiving showed the name copied onto the RSVP row at the moment someone
-- RSVP'd. A member who RSVP'd before filling in their profile was listed as
-- "NODE member", and stayed that way after adding their name.
-- Read the name from the profile every time; the stored copy is only a
-- fallback for a profile that still has no name.

create or replace function public.get_nodesgiving()
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_admin boolean;
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;
  select role in ('admin', 'super_admin') into v_admin from public.profiles where id = auth.uid();
  -- One statement provides a consistent snapshot; personal notes and the
  -- attendee roster are only returned to their owner or a host.
  return (
    with public_commitments as (
      select c.profile_id, jsonb_build_object('item_id',c.item_id,'dish_name',c.dish_name,'servings',c.servings,'co_cooks',c.co_cooks,'member_name',coalesce(nullif(trim(concat_ws(' ',cp.first_name,cp.last_name)),''),r.name),'is_mine',c.profile_id=auth.uid()) as entry
      from public.nodesgiving_commitments c join public.nodesgiving_rsvps r on r.profile_id=c.profile_id join public.profiles cp on cp.id=c.profile_id
    ), people as (
      select r.profile_id, coalesce(nullif(trim(concat_ws(' ',p.first_name,p.last_name)),''),r.name) as name, r.status, r.has_guest, r.guest_name, r.dietary_notes, r.updated_at, r.guest_dietary_notes, r.revision,
        coalesce(p.dietary_restrictions, '') as profile_dietary_notes, coalesce((select jsonb_agg(c.item_id) from public.nodesgiving_commitments c where c.profile_id = r.profile_id), '[]'::jsonb) as item_ids, coalesce((select jsonb_agg(pc.entry) from public_commitments pc where pc.profile_id=r.profile_id),'[]'::jsonb) as contributions
      from public.nodesgiving_rsvps r join public.profiles p on p.id = r.profile_id
    )
    select jsonb_build_object(
      'event', (select to_jsonb(e) from public.nodesgiving_event e),
      'isAdmin', coalesce(v_admin, false),
      'menu', coalesce((select jsonb_agg(to_jsonb(m) || jsonb_build_object('claimed', (select count(*) from public.nodesgiving_commitments c where c.item_id = m.id)) order by m.category, m.name) from public.nodesgiving_menu m), '[]'::jsonb),
      'profileDietaryNotes', coalesce((select dietary_restrictions from public.profiles where id = auth.uid()), ''),
      'commitments', coalesce((select jsonb_agg(entry order by entry->>'dish_name') from public_commitments),'[]'::jsonb),
      'suggestions', coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'member_name',concat_ws(' ',p.first_name,p.last_name),'dish_name',s.dish_name,'category',s.category,'servings',s.servings,'co_cooks',s.co_cooks,'notes',s.notes,'status',s.status,'host_note',s.host_note,'is_mine',s.profile_id=auth.uid()) order by s.created_at desc)
        from public.nodesgiving_suggestions s join public.profiles p on p.id=s.profile_id where s.profile_id=auth.uid() or v_admin),'[]'::jsonb),
      'mine', (select to_jsonb(p) from people p where profile_id = auth.uid()),
      'attendees', case when v_admin then coalesce((select jsonb_agg(to_jsonb(p) order by p.name) from people p), '[]'::jsonb) else '[]'::jsonb end,
      'counts', jsonb_build_object(
        'going', (select count(*) from people where status = 'going'),
        'guests', (select count(*) from people where status = 'going' and has_guest),
        'needs_response', (select count(*) from people where status = 'needs_response'),
        'declined', (select count(*) from people where status = 'declined')
      )
    )
  );
end;
$function$;
