-- תגיד · פרימיום: הצעת מחיר מהירה, איש המכירות והעוזר האישי
-- מריצים אחרי 0001_tagid.sql. אפשר להריץ שוב בלי נזק.

-- מזהה ציבורי לקישור של העסק (לא חושף את מזהה החשבון)
alter table public.businesses add column if not exists public_id text;
update public.businesses set public_id = encode(gen_random_bytes(6),'hex') where public_id is null;
alter table public.businesses alter column public_id set default encode(gen_random_bytes(6),'hex');
create unique index if not exists businesses_public_id_idx on public.businesses(public_id);

-- פרימיום נדלק ידנית בשלב הפיילוט (עד שנקבע מחיר ומוצר בחנויות)
alter table public.subscriptions add column if not exists premium boolean not null default false;

-- פניות שהגיעו מהקישור "הצעת מחיר מהירה"
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  token text not null default encode(gen_random_bytes(12),'hex'),
  client_name text not null,
  phone text not null,
  request text not null,                       -- מה שהלקוח כתב, מילה במילה
  items jsonb not null default '[]'::jsonb,    -- [{id,name,qty,unit}] רק פריטים מהמחירון, עם המחיר שהיה בו באותו רגע
  unknown jsonb not null default '[]'::jsonb,  -- דברים שהלקוח ביקש ואין להם מחיר במחירון
  sum numeric not null default 0,              -- לפני מע"מ, אחרי הנחה
  vat numeric not null default 0,
  total numeric not null default 0,
  discount numeric not null default 0,         -- אחוז הנחה שאושר
  discount_ask numeric,                        -- אחוז שהלקוח ביקש ומחכה לבעל העסק
  meeting_at timestamptz,                      -- מועד שהלקוח ביקש
  meeting_ok boolean not null default false,   -- בעל העסק אישר
  status text not null default 'new' check (status in ('new','meeting','discount','handoff','won','lost')),
  messages jsonb not null default '[]'::jsonb, -- [{r:'c'|'a', t:'…', at:'…'}]
  seen boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists leads_biz_idx on public.leads(business_id, created_at desc);

alter table public.leads enable row level security;
drop policy if exists leads_own on public.leads;
create policy leads_own on public.leads for select using (business_id = auth.uid());
drop policy if exists leads_upd on public.leads;
create policy leads_upd on public.leads for update using (business_id = auth.uid()) with check (business_id = auth.uid());
drop policy if exists leads_del on public.leads;
create policy leads_del on public.leads for delete using (business_id = auth.uid());

-- מונה שימוש יומי ב-AI, כדי שעסק אחד (או מישהו שמציף קישור) לא ייצר חשבון גדול
create table if not exists public.ai_usage (
  business_id uuid not null references public.businesses(id) on delete cascade,
  day date not null,
  kind text not null,          -- 'sales' / 'assistant'
  n int not null default 0,
  primary key (business_id, day, kind)
);
alter table public.ai_usage enable row level security;
drop policy if exists ai_usage_own on public.ai_usage;
create policy ai_usage_own on public.ai_usage for select using (business_id = auth.uid() or public.is_admin());

-- מעלה את המונה ומחזיר אם עוד מותר (נקרא רק מהשרת)
create or replace function public.ai_bump(p_business uuid, p_kind text, p_limit int) returns boolean
language plpgsql security definer set search_path = public as $$
declare cur int;
begin
  insert into public.ai_usage(business_id,day,kind,n) values (p_business, (now() at time zone 'Asia/Jerusalem')::date, p_kind, 1)
    on conflict (business_id,day,kind) do update set n = public.ai_usage.n + 1
    returning n into cur;
  return cur <= p_limit;
end $$;
revoke all on function public.ai_bump(uuid,text,int) from public, anon, authenticated;

-- מה האפליקציה צריכה לדעת על הפרימיום
create or replace function public.my_premium() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); b public.businesses; s public.subscriptions;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  select * into b from public.businesses where id = uid;
  select * into s from public.subscriptions where business_id = uid;
  return jsonb_build_object('premium', coalesce(s.premium,false), 'public_id', b.public_id);
end $$;
grant execute on function public.my_premium() to authenticated;

-- הדלקת פרימיום לעסק בפיילוט (רק מנהל):
--   update public.subscriptions set premium = true
--   where business_id = (select id from auth.users where email = 'המייל-של-העסק');
