-- Members can flag something in the app that looks wrong (a name, a badge
-- count, a balance, a roster entry). Admins work through the list and can
-- leave a note back.
--
-- Access: a member sees and creates only their own reports. Admins and super
-- admins see all of them and are the only ones who can resolve or delete.
-- Committee members are deliberately not included: reports can mention money.

create table if not exists public.discrepancy_reports (
  id          uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  area        text not null check (area in ('profile', 'history', 'payments', 'roster', 'jobs', 'other')),
  page_path   text check (char_length(page_path) <= 300),
  body        text not null check (char_length(body) between 5 and 2000),
  status      text not null default 'open' check (status in ('open', 'resolved')),
  admin_note  text check (char_length(admin_note) <= 2000),
  resolved_at timestamptz,
  resolved_by uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);

alter table public.discrepancy_reports enable row level security;

create policy "Members see their own reports, admins see all"
  on public.discrepancy_reports for select
  using (
    reporter_id = auth.uid()
    or exists (select 1 from public.profiles
               where id = auth.uid() and role in ('admin', 'super_admin'))
  );

create policy "Members file their own reports"
  on public.discrepancy_reports for insert
  with check (reporter_id = auth.uid() and status = 'open' and admin_note is null);

create policy "Admins resolve reports"
  on public.discrepancy_reports for update
  using (exists (select 1 from public.profiles
                 where id = auth.uid() and role in ('admin', 'super_admin')));

create policy "Admins delete reports"
  on public.discrepancy_reports for delete
  using (exists (select 1 from public.profiles
                 where id = auth.uid() and role in ('admin', 'super_admin')));

create index if not exists discrepancy_reports_status
  on public.discrepancy_reports (status, created_at desc);
create index if not exists discrepancy_reports_reporter
  on public.discrepancy_reports (reporter_id, created_at desc);
