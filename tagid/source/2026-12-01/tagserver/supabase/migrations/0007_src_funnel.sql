-- תגיד · מעקב לפי מקור (src): כניסות, לחיצות לחנויות, אירועי אתר
-- מריצים פעם אחת ב-Supabase: SQL Editor. בטוח להרצה חוזרת.
create table if not exists public.site_events (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  ev text not null, page text, src text, sid text
);
alter table public.site_events add column if not exists created_at timestamptz not null default now();
alter table public.site_events add column if not exists page text;
alter table public.site_events add column if not exists src text;
alter table public.site_events add column if not exists sid text;
create index if not exists site_events_src_idx on public.site_events (src, created_at);
alter table public.site_events enable row level security;
drop policy if exists site_events_ins on public.site_events;
create policy site_events_ins on public.site_events for insert to anon, authenticated with check (true);

-- לכל מקור: מבקרים (סשנים), מי שלחץ על חנות, ופירוט לכל חנות
create or replace function public.admin_src_funnel(p_days int default 14)
returns table(src text, visitors bigint, store bigint, appstore bigint, play bigint, demo bigint, leads bigint, last_at timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not admin'; end if;
  return query
  select coalesce(nullif(e.src,''),'ישיר') as src,
    count(distinct e.sid) filter (where e.ev in ('visit')),
    count(distinct e.sid) filter (where e.ev in ('to-appstore','to-play','click-appstore','click-play') or e.ev in ('dl-hero-appstore','dl-hero-play') or e.ev like 'dl-%appstore%' or e.ev like 'dl-%play%'),
    count(distinct e.sid) filter (where e.ev in ('to-appstore','click-appstore') or e.ev like 'dl-%appstore%'),
    count(distinct e.sid) filter (where e.ev in ('to-play','click-play') or e.ev like 'dl-%play%'),
    count(distinct e.sid) filter (where e.ev in ('demo','dl-demo') or e.ev like 'demo%'),
    count(distinct e.sid) filter (where e.ev in ('sent','app')),
    max(e.created_at)
  from public.site_events e
  where e.created_at >= now() - make_interval(days => greatest(1, least(p_days, 90)))
  group by 1 order by 3 desc nulls last, 2 desc;
end $$;
revoke all on function public.admin_src_funnel(int) from public, anon;
grant execute on function public.admin_src_funnel(int) to authenticated;

-- אירועים לפי סוג (גלילה, קליקים, שאלות נפוצות...) לתקופה
create or replace function public.admin_ev_counts(p_days int default 14)
returns table(page text, ev text, sessions bigint)
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not admin'; end if;
  return query
  select e.page, e.ev, count(distinct e.sid) from public.site_events e
  where e.created_at >= now() - make_interval(days => greatest(1, least(p_days, 90)))
  group by 1,2 order by 3 desc;
end $$;
revoke all on function public.admin_ev_counts(int) from public, anon;
grant execute on function public.admin_ev_counts(int) to authenticated;
