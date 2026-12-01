-- תגיד · חיבורים למערכות חיצוניות של בעל המקצוע (מורנינג, Grow)
-- המפתחות נשמרים מוצפנים, ורק פונקציות השרת (service role) קוראות אותם. אין שום policy ללקוח על הטבלה הזו.

create table if not exists public.integrations (
  business_id uuid not null references public.businesses(id) on delete cascade,
  provider    text not null check (provider in ('morning','grow')),
  creds       text not null,                 -- AES-GCM, מוצפן בפונקציה עם INTEGRATIONS_KEY
  label       text,                          -- שם העסק כפי שחזר מהספק, להצגה בלבד
  verified    boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (business_id, provider)
);
alter table public.integrations enable row level security;
-- בכוונה בלי policies: הלקוח לא קורא ולא כותב לטבלה הזו ישירות.

-- מסמכים וקישורי תשלום שנוצרו מהצעה, כדי לא ליצור פעמיים וכדי להציג סטטוס
create table if not exists public.integration_docs (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  provider    text not null check (provider in ('morning','grow')),
  kind        text not null,                 -- request | invoice | paylink
  quote_no    text not null,
  ext_id      text,                          -- מזהה המסמך או התהליך אצל הספק
  ext_number  text,                          -- מספר המסמך כפי שהלקוח רואה
  url         text,
  amount      numeric(12,2),
  status      text not null default 'created',  -- created | paid | failed
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (business_id, provider, kind, quote_no)
);
alter table public.integration_docs enable row level security;
drop policy if exists integ_docs_own on public.integration_docs;
create policy integ_docs_own on public.integration_docs for select using (business_id = auth.uid() or public.is_admin());
create index if not exists integration_docs_quote on public.integration_docs (business_id, quote_no);
