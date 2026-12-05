-- The Setup Access Pass allocation per build day was written into the Reports
-- page for 2026. It is a per-year setting, so it belongs on the camp year.
-- Keys are dates (YYYY-MM-DD), values are the number of passes issued that day.

alter table public.camp_years
  add column if not exists sap_quota jsonb not null default '{}'::jsonb;

comment on column public.camp_years.sap_quota is
  'Setup Access Passes issued per build day: {"YYYY-MM-DD": count}. Days before start_date with no entry count as 0.';

update public.camp_years
set sap_quota = '{"2026-08-25": 6, "2026-08-26": 12, "2026-08-27": 10, "2026-08-28": 4}'::jsonb
where year = 2026 and sap_quota = '{}'::jsonb;
