-- תגיד · תשתית לבוט וואטסאפ (טיוטה. לא להריץ על הפרודקשן בלי אישור של רן)
-- הזרימה: בעל המקצוע שולח לבוט הודעה קולית או טקסט, השרת שומר את מה שנאמר כטיוטה,
-- והבוט מחזיר קישור שפותח את האפליקציה עם הטיוטה. ההצעה עצמה נבנית באפליקציה, עם אותו מנוע ומחירון.

-- ---------- חיבור מספר וואטסאפ לעסק ----------
-- בעל המקצוע לוחץ באפליקציה "לחבר וואטסאפ", מקבל קוד של 6 ספרות ושולח אותו לבוט.
create table if not exists public.wa_links (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  wa_phone text unique,                       -- בפורמט בינלאומי בלי פלוס, למשל 972521234567
  code text,                                  -- קוד חיבור חד-פעמי
  code_expires timestamptz,
  linked_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.wa_links enable row level security;
drop policy if exists wal_sel on public.wa_links;
create policy wal_sel on public.wa_links for select using (business_id = auth.uid());
-- כתיבה רק דרך הפונקציות למטה ודרך השרת (service role)

-- ---------- טיוטות שהגיעו מהבוט ----------
create table if not exists public.wa_drafts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  wa_msg_id text unique,                      -- מונע טיפול כפול כשמטא שולחת שוב את אותה הודעה
  kind text not null check (kind in ('text','audio')),
  transcript text not null,
  status text not null default 'new' check (status in ('new','opened','sent','dropped')),
  created_at timestamptz not null default now(),
  opened_at timestamptz
);
create index if not exists wa_drafts_biz on public.wa_drafts(business_id, created_at desc);
alter table public.wa_drafts enable row level security;
drop policy if exists wad_sel on public.wa_drafts;
create policy wad_sel on public.wa_drafts for select using (business_id = auth.uid());
drop policy if exists wad_upd on public.wa_drafts;
create policy wad_upd on public.wa_drafts for update using (business_id = auth.uid()) with check (business_id = auth.uid());

-- ---------- קוד חיבור (נקרא מהאפליקציה) ----------
create or replace function public.wa_link_code() returns text
language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  c := lpad((floor(random()*1000000))::int::text, 6, '0');
  insert into wa_links(business_id, code, code_expires) values (auth.uid(), c, now() + interval '15 minutes')
  on conflict (business_id) do update set code = excluded.code, code_expires = excluded.code_expires;
  return c;
end $$;
revoke all on function public.wa_link_code() from public;
grant execute on function public.wa_link_code() to authenticated;

-- ניתוק (מהאפליקציה)
create or replace function public.wa_unlink() returns void
language sql security definer set search_path = public as $$
  update wa_links set wa_phone = null, linked_at = null, code = null where business_id = auth.uid();
$$;
revoke all on function public.wa_unlink() from public;
grant execute on function public.wa_unlink() to authenticated;
