-- תגיד · "הלקוח פתח" + התראות במייל + גיבוי נתוני האפליקציה

-- 1) מעקב פתיחה של קישור ההצעה
alter table public.quote_links
  add column if not exists opened_at timestamptz,
  add column if not exists open_count int not null default 0,
  add column if not exists notified_open boolean not null default false,
  add column if not exists notified_approve boolean not null default false;

-- הלקוח (בלי חשבון) מסמן פתיחה. מאומת לפי הטוקן שבקישור.
create or replace function public.mark_quote_opened(p_id uuid, p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare q public.quote_links;
begin
  update public.quote_links set open_count = open_count + 1, opened_at = coalesce(opened_at, now())
   where id = p_id and token = p_token returning * into q;
  if not found then return jsonb_build_object('ok', false); end if;
  return jsonb_build_object('ok', true, 'first', q.open_count = 1);
end $$;
revoke all on function public.mark_quote_opened(uuid, text) from public;
grant execute on function public.mark_quote_opened(uuid, text) to anon, authenticated;

-- בעל העסק מקבל עדכון חי כשהקישור נפתח
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'quote_links') then
    alter publication supabase_realtime add table public.quote_links;
  end if;
end $$;

-- 2) גיבוי: עותק אחד, האחרון, של נתוני האפליקציה לכל עסק
create table if not exists public.app_backups (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  data        jsonb not null,
  quotes      int not null default 0,
  updated_at  timestamptz not null default now(),
  constraint app_backups_size check (octet_length(data::text) < 6000000)
);
alter table public.app_backups enable row level security;
drop policy if exists bk_sel on public.app_backups;
create policy bk_sel on public.app_backups for select using (business_id = auth.uid());
drop policy if exists bk_ins on public.app_backups;
create policy bk_ins on public.app_backups for insert with check (business_id = auth.uid());
drop policy if exists bk_upd on public.app_backups;
create policy bk_upd on public.app_backups for update using (business_id = auth.uid()) with check (business_id = auth.uid());
