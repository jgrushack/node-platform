-- Nodesgiving 2026 (Nov 21) is over.
-- 1. Reject RSVP / dish / menu / suggestion writes once the event date has passed.
-- 2. Award attendees a "Nodesgiving 2026" entry in profiles.node_events_attended
--    (drives the Nodesgiving badge on the members directory + profile).

create or replace function public.nodesgiving_reject_after_event()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if exists (select 1 from public.nodesgiving_event where event_date < current_date) then
    raise exception 'Nodesgiving has wrapped. RSVPs and dish signups are closed.' using errcode = 'P0001';
  end if;
  return coalesce(new, old);
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['nodesgiving_rsvps','nodesgiving_commitments','nodesgiving_menu','nodesgiving_suggestions'] loop
    execute format('drop trigger if exists nodesgiving_closed on public.%I', t);
    execute format('create trigger nodesgiving_closed before insert or update or delete on public.%I
                    for each row execute function public.nodesgiving_reject_after_event()', t);
  end loop;
end $$;

-- Badge backfill: everyone whose final RSVP was "going".
update public.profiles p
set node_events_attended = coalesce(p.node_events_attended, '{}') || array['Nodesgiving 2026']
from public.nodesgiving_rsvps r
where r.profile_id = p.id
  and r.status = 'going'
  and not ('Nodesgiving 2026' = any(coalesce(p.node_events_attended, '{}')));
