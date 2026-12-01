-- תגיד · מסד הנתונים (Supabase / Postgres)
-- כל עסק רואה רק את עצמו. מנויים משתנים רק דרך השרת (Grow) או דרך מנהל.

-- ---------- מסלולים ----------
create table if not exists public.plans (
  id text primary key,
  name text not null,
  quota int not null,                 -- הצעות בחודש (בהתנסות: סה"כ)
  lifetime boolean not null default false,
  price_m numeric not null default 0, -- כולל מע"מ
  price_y numeric not null default 0
);
insert into public.plans(id,name,quota,lifetime,price_m,price_y) values
  ('free','התנסות',5,true,0,0),
  ('basic','בסיסי',20,false,49,490),
  ('pro','מקצועי',60,false,89,890),
  ('biz','עסק',150,false,149,1490)
on conflict (id) do update set name=excluded.name, quota=excluded.quota, lifetime=excluded.lifetime, price_m=excluded.price_m, price_y=excluded.price_y;

-- ---------- עסקים ----------
create table if not exists public.businesses (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  name text,
  phone text,
  data jsonb not null default '{}'::jsonb,   -- מחירון, הצעות, כרטיסי עבודה והגדרות של האפליקציה
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.subscriptions (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  plan text not null default 'free' references public.plans(id),
  status text not null default 'active' check (status in ('active','past_due','canceled')),
  period text not null default 'm' check (period in ('m','y')),
  current_period_end timestamptz,            -- null בהתנסות
  extra_quotes int not null default 0,       -- חבילות תוספת שנקנו (לא פגות)
  grow_regular_id text,                      -- קוד הוראת הקבע ב-Grow
  store text not null default 'grow',        -- איפה שולם: grow / apple / google
  store_original_id text,                    -- מזהה המנוי בחנות (Apple originalTransactionId / Google purchaseToken)
  updated_at timestamptz not null default now()
);
create index if not exists subscriptions_grow_regular_idx on public.subscriptions(grow_regular_id);
alter table public.subscriptions add column if not exists store text not null default 'grow';
alter table public.subscriptions add column if not exists store_original_id text;
create index if not exists subscriptions_store_orig_idx on public.subscriptions(store_original_id);

create table if not exists public.usage (
  business_id uuid not null references public.businesses(id) on delete cascade,
  month date not null,
  quotes int not null default 0,
  primary key (business_id, month)
);

create table if not exists public.payments (
  id bigserial primary key,
  business_id uuid references public.businesses(id) on delete set null,
  kind text not null check (kind in ('first','renewal','failed','extra','manual','cancel','store','store_end')),
  plan text,
  amount numeric,
  grow_transaction text,
  raw jsonb,
  created_at timestamptz not null default now()
);
create unique index if not exists payments_tx_unique on public.payments(grow_transaction) where grow_transaction is not null;

-- הצעות שנשלחו ללקוח עם קישור (כדי שאישור הלקוח יגיע לשרת)
create table if not exists public.quote_links (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  number text not null,
  token text not null default encode(gen_random_bytes(12),'hex'),
  total numeric,
  deposit numeric,
  created_at timestamptz not null default now()
);

create table if not exists public.approvals (
  id bigserial primary key,
  quote_id uuid not null unique references public.quote_links(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  client_name text not null,
  signature text,                 -- תמונת החתימה (data URL)
  deposit numeric,
  paid_claim boolean not null default false,
  confirmed boolean not null default false,
  seen boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.admins (user_id uuid primary key references auth.users(id) on delete cascade);

-- ---------- עסק חדש נוצר אוטומטית בהרשמה ----------
create or replace function public.on_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.businesses(id,email) values (new.id,new.email) on conflict do nothing;
  insert into public.subscriptions(business_id) values (new.id) on conflict do nothing;
  return new;
end $$;
drop trigger if exists tagid_on_new_user on auth.users;
create trigger tagid_on_new_user after insert on auth.users for each row execute function public.on_new_user();

-- ---------- עזר ----------
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.admins where user_id = auth.uid())
$$;

-- המסלול שבתוקף כרגע: מסלול בתשלום שפג (או חיוב שנכשל מעל 3 ימים) חוזר להתנסות
create or replace function public.effective_plan(p_business uuid) returns text
language sql stable security definer set search_path = public as $$
  select case
    when s.plan = 'free' then 'free'
    when s.status = 'canceled' and (s.current_period_end is null or s.current_period_end < now()) then 'free'
    when s.current_period_end is null then 'free'
    when s.current_period_end + interval '3 days' < now() then 'free'
    else s.plan end
  from public.subscriptions s where s.business_id = p_business
$$;

create or replace function public.month_start() returns date language sql stable as $$
  select date_trunc('month', now() at time zone 'Asia/Jerusalem')::date
$$;

-- ---------- מצב המסלול לאפליקציה ----------
create or replace function public.my_plan() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); p text; pl public.plans; used int; s public.subscriptions;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  p := coalesce(public.effective_plan(uid),'free');
  select * into pl from public.plans where id = p;
  select * into s from public.subscriptions where business_id = uid;
  if pl.lifetime then
    select coalesce(sum(quotes),0) into used from public.usage where business_id = uid;
  else
    select coalesce(quotes,0) into used from public.usage where business_id = uid and month = public.month_start();
    used := coalesce(used,0);
  end if;
  return jsonb_build_object(
    'plan', p, 'plan_name', pl.name, 'quota', pl.quota, 'lifetime', pl.lifetime,
    'used', used, 'extra', coalesce(s.extra_quotes,0),
    'remaining', greatest(pl.quota - used, 0) + coalesce(s.extra_quotes,0),
    'status', s.status, 'period', s.period, 'period_end', s.current_period_end,
    'past_due', (s.status = 'past_due'), 'store', coalesce(s.store,'grow'));
end $$;

-- ---------- שליחת הצעה: סופר ונועל לפי המכסה ----------
create or replace function public.consume_quote() returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); p text; pl public.plans; used int; extra int;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  p := coalesce(public.effective_plan(uid),'free');
  select * into pl from public.plans where id = p;
  select extra_quotes into extra from public.subscriptions where business_id = uid for update;
  if pl.lifetime then
    select coalesce(sum(quotes),0) into used from public.usage where business_id = uid;
  else
    select coalesce(quotes,0) into used from public.usage where business_id = uid and month = public.month_start();
    used := coalesce(used,0);
  end if;
  if used < pl.quota then
    insert into public.usage(business_id,month,quotes) values (uid, public.month_start(), 1)
      on conflict (business_id,month) do update set quotes = public.usage.quotes + 1;
  elsif coalesce(extra,0) > 0 then
    update public.subscriptions set extra_quotes = extra_quotes - 1, updated_at = now() where business_id = uid;
  else
    return jsonb_build_object('ok', false, 'reason', 'quota', 'plan', p);
  end if;
  return jsonb_build_object('ok', true) || public.my_plan();
end $$;

-- ---------- קישור ללקוח ----------
create or replace function public.publish_quote(p_number text, p_total numeric, p_deposit numeric) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); r public.quote_links;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  insert into public.quote_links(business_id,number,total,deposit) values (uid,p_number,p_total,p_deposit) returning * into r;
  return jsonb_build_object('id', r.id, 'token', r.token);
end $$;

-- הלקוח מאשר (בלי חשבון). מאומת לפי הטוקן שבקישור.
create or replace function public.submit_approval(p_id uuid, p_token text, p_name text, p_signature text, p_deposit numeric, p_paid boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare q public.quote_links;
begin
  select * into q from public.quote_links where id = p_id and token = p_token;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  if length(coalesce(p_name,'')) < 2 then return jsonb_build_object('ok', false, 'reason', 'name'); end if;
  if length(coalesce(p_signature,'')) > 400000 then return jsonb_build_object('ok', false, 'reason', 'too_big'); end if;
  insert into public.approvals(quote_id,business_id,client_name,signature,deposit,paid_claim)
    values (q.id,q.business_id,p_name,p_signature,p_deposit,coalesce(p_paid,false))
    on conflict (quote_id) do nothing;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- תשלומים (נקרא רק מהשרת, עם מפתח השירות) ----------
create or replace function public.apply_payment(p_business uuid, p_kind text, p_plan text, p_period text, p_amount numeric, p_tx text, p_regular_id text, p_raw jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.subscriptions; base timestamptz; add_int interval;
begin
  -- אותה עסקה פעמיים? מתעלמים
  if p_tx is not null and exists(select 1 from public.payments where grow_transaction = p_tx) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  if p_business is null and p_regular_id is not null then
    select business_id into p_business from public.subscriptions where grow_regular_id = p_regular_id;
  end if;
  if p_business is null then raise exception 'unknown_business'; end if;
  select * into s from public.subscriptions where business_id = p_business for update;

  if p_kind in ('first','renewal','manual') then
    add_int := case when coalesce(p_period, s.period) = 'y' then interval '1 year' else interval '1 month' end;
    base := greatest(coalesce(s.current_period_end, now()), now());
    update public.subscriptions set
      plan = coalesce(p_plan, s.plan), period = coalesce(p_period, s.period), status = 'active',
      current_period_end = base + add_int, grow_regular_id = coalesce(p_regular_id, s.grow_regular_id), updated_at = now()
      where business_id = p_business;
  elsif p_kind = 'extra' then
    update public.subscriptions set extra_quotes = extra_quotes + 10, updated_at = now() where business_id = p_business;
  elsif p_kind = 'failed' then
    update public.subscriptions set status = 'past_due', updated_at = now() where business_id = p_business;
  elsif p_kind = 'cancel' then
    update public.subscriptions set status = 'canceled', updated_at = now() where business_id = p_business;
  end if;
  insert into public.payments(business_id,kind,plan,amount,grow_transaction,raw) values (p_business,p_kind,p_plan,p_amount,p_tx,p_raw);
  return jsonb_build_object('ok', true);
end $$;

-- ---------- ניהול (רק לרן) ----------
create or replace function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  return jsonb_build_object(
    'businesses', (select coalesce(jsonb_agg(x order by x.created_at desc),'[]'::jsonb) from (
      select b.id, b.email, b.name, b.phone, b.created_at, s.plan, public.effective_plan(b.id) as effective, s.status, s.period, s.current_period_end, s.extra_quotes,
        (select coalesce(quotes,0) from public.usage u where u.business_id=b.id and u.month=public.month_start()) as used_month,
        (select coalesce(sum(quotes),0) from public.usage u where u.business_id=b.id) as used_total
      from public.businesses b join public.subscriptions s on s.business_id=b.id) x),
    'payments', (select coalesce(jsonb_agg(p order by p.created_at desc),'[]'::jsonb) from (select id,business_id,kind,plan,amount,created_at from public.payments order by created_at desc limit 200) p),
    'mrr', (select coalesce(sum(case when s.period='y' then pl.price_y/12.0 else pl.price_m end),0)
            from public.subscriptions s join public.plans pl on pl.id=s.plan
            where public.effective_plan(s.business_id) <> 'free')
  );
end $$;

create or replace function public.admin_set_plan(p_business uuid, p_plan text, p_months int) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  if p_plan = 'free' then
    update public.subscriptions set plan='free', status='active', current_period_end=null, updated_at=now() where business_id=p_business;
  else
    update public.subscriptions set plan=p_plan, status='active',
      current_period_end = greatest(coalesce(current_period_end,now()),now()) + make_interval(months => greatest(p_months,1)), updated_at=now()
      where business_id=p_business;
  end if;
  insert into public.payments(business_id,kind,plan,amount,raw) values (p_business,'manual',p_plan,0,jsonb_build_object('by',auth.uid(),'months',p_months));
  return jsonb_build_object('ok', true);
end $$;

-- ---------- הרשאות ----------
alter table public.plans enable row level security;
alter table public.businesses enable row level security;
alter table public.subscriptions enable row level security;
alter table public.usage enable row level security;
alter table public.payments enable row level security;
alter table public.quote_links enable row level security;
alter table public.approvals enable row level security;
alter table public.admins enable row level security;

drop policy if exists plans_read on public.plans;
create policy plans_read on public.plans for select using (true);

drop policy if exists biz_own on public.businesses;
create policy biz_own on public.businesses for select using (id = auth.uid() or public.is_admin());
drop policy if exists biz_upd on public.businesses;
create policy biz_upd on public.businesses for update using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists sub_own on public.subscriptions;
create policy sub_own on public.subscriptions for select using (business_id = auth.uid() or public.is_admin());

drop policy if exists usage_own on public.usage;
create policy usage_own on public.usage for select using (business_id = auth.uid() or public.is_admin());

drop policy if exists pay_own on public.payments;
create policy pay_own on public.payments for select using (business_id = auth.uid() or public.is_admin());

drop policy if exists ql_own on public.quote_links;
create policy ql_own on public.quote_links for select using (business_id = auth.uid());

drop policy if exists appr_own on public.approvals;
create policy appr_own on public.approvals for select using (business_id = auth.uid());
drop policy if exists appr_seen on public.approvals;
create policy appr_seen on public.approvals for update using (business_id = auth.uid()) with check (business_id = auth.uid());

-- הפונקציות שמשנות מנויים חסומות לאפליקציה ולגולשים: רק השרת (service_role) קורא להן
revoke all on function public.apply_payment(uuid,text,text,text,numeric,text,text,jsonb) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname='anon') then
    execute 'revoke all on function public.apply_payment(uuid,text,text,text,numeric,text,text,jsonb) from anon, authenticated';
    execute 'grant execute on function public.submit_approval(uuid,text,text,text,numeric,boolean) to anon, authenticated';
  end if;
end $$;

-- התראות בזמן אמת על אישורי לקוחות
do $$ begin
  if exists (select 1 from pg_publication where pubname='supabase_realtime') then
    execute 'alter publication supabase_realtime add table public.approvals';
  end if;
exception when duplicate_object then null; end $$;

-- מחיקת חשבון מתוך האפליקציה (חובה באפ סטור)
-- נשמר רישום קטן כדי שתדע לבטל הוראת קבע ב-Grow אם הייתה
create table if not exists public.account_deletions (
  id bigserial primary key,
  email text,
  plan text,
  status text,
  grow_regular_id text,
  deleted_at timestamptz not null default now(),
  handled boolean not null default false
);
alter table public.account_deletions enable row level security;
drop policy if exists del_admin on public.account_deletions;
create policy del_admin on public.account_deletions for all using (public.is_admin()) with check (public.is_admin());

create or replace function public.delete_my_account() returns jsonb
language plpgsql security definer set search_path = public, auth as $$
declare uid uuid := auth.uid(); s record; em text;
begin
  if uid is null then raise exception 'not signed in'; end if;
  select email into em from auth.users where id = uid;
  select plan, status, grow_regular_id into s from public.subscriptions where business_id = uid;
  insert into public.account_deletions(email, plan, status, grow_regular_id)
    values (em, coalesce(s.plan,'free'), s.status, s.grow_regular_id);
  delete from public.admins where user_id = uid;
  delete from auth.users where id = uid;   -- מוחק בשרשרת את העסק, ההצעות, האישורים והמנוי
  return jsonb_build_object('ok', true, 'had_paid', coalesce(s.plan,'free') <> 'free');
end $$;
revoke all on function public.delete_my_account() from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname='authenticated') then
    execute 'grant execute on function public.delete_my_account() to authenticated';
  end if;
end $$;


-- ---------- מנויים דרך אפל וגוגל (רכישה בתוך האפליקציה) ----------
-- נקרא רק מהשרת (service_role), אחרי שהחתימה של אפל/גוגל אומתה
create or replace function public.apply_store(p_business uuid, p_store text, p_product text, p_original text, p_tx text,
  p_expires timestamptz, p_active boolean, p_amount numeric, p_raw jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare m text[]; v_plan text; v_period text; s public.subscriptions;
begin
  m := regexp_match(coalesce(p_product,''), '^studio\.ryk\.tagid\.(basic|pro|biz)\.(m|y)$');
  if m is null then raise exception 'unknown_product %', p_product; end if;
  v_plan := m[1]; v_period := m[2];
  if p_tx is not null and exists(select 1 from public.payments where grow_transaction = p_store||':'||p_tx) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  if p_business is null and p_original is not null then
    select business_id into p_business from public.subscriptions where store_original_id = p_original;
  end if;
  if p_business is null then raise exception 'unknown_business'; end if;
  select * into s from public.subscriptions where business_id = p_business for update;
  if not found then raise exception 'unknown_business'; end if;
  if p_active then
    update public.subscriptions set plan = v_plan, period = v_period, status = 'active',
      current_period_end = p_expires, store = p_store, store_original_id = p_original, updated_at = now()
      where business_id = p_business;
  else
    -- פג, בוטל או הוחזר: נסגר רק אם זה אותו מנוי מהחנות
    update public.subscriptions set status = 'canceled',
      current_period_end = least(coalesce(current_period_end, now()), coalesce(p_expires, now())), updated_at = now()
      where business_id = p_business and store = p_store and store_original_id = p_original;
  end if;
  insert into public.payments(business_id,kind,plan,amount,grow_transaction,raw)
    values (p_business, case when p_active then 'store' else 'store_end' end, v_plan, p_amount,
            case when p_tx is null then null else p_store||':'||p_tx end, p_raw);
  return jsonb_build_object('ok', true, 'plan', v_plan, 'period', v_period, 'active', p_active);
end $$;
revoke all on function public.apply_store(uuid,text,text,text,text,timestamptz,boolean,numeric,jsonb) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname='anon') then
    execute 'revoke all on function public.apply_store(uuid,text,text,text,text,timestamptz,boolean,numeric,jsonb) from anon, authenticated';
  end if;
end $$;
