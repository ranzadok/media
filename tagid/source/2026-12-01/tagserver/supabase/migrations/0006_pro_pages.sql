-- תגיד · דף ציבורי לבעל מקצוע (tagid.co.il/b/<slug>), שגוגל מאנדקס ולקוחות מוצאים
-- טיוטה: לא להריץ על הפרודקשן בלי אישור של רן.
-- רק בעל העסק מפרסם את הדף שלו, ורק אחרי שסימן "להופיע בגוגל". פנייה מהדף נכנסת לטבלת leads הקיימת.

create table if not exists public.pro_pages (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{2,39}$'),
  published boolean not null default false,
  data jsonb not null default '{}'::jsonb,   -- שם, תחום, אזור, טלפון, על העסק, תווי אמון, רשתות, ביקורות שאושרו
  updated_at timestamptz not null default now()
);
alter table public.pro_pages enable row level security;
drop policy if exists pp_public on public.pro_pages;
create policy pp_public on public.pro_pages for select using (published or business_id = auth.uid());
drop policy if exists pp_ins on public.pro_pages;
create policy pp_ins on public.pro_pages for insert with check (business_id = auth.uid());
drop policy if exists pp_upd on public.pro_pages;
create policy pp_upd on public.pro_pages for update using (business_id = auth.uid()) with check (business_id = auth.uid());
drop policy if exists pp_del on public.pro_pages;
create policy pp_del on public.pro_pages for delete using (business_id = auth.uid());
grant select on public.pro_pages to anon;

-- פנייה מהדף הציבורי. בלי הרשמה. מגבלה: עד 3 פניות ביום מאותו טלפון לאותו עסק, ועד 40 ביום לעסק.
create or replace function public.page_lead(p_slug text, p_name text, p_phone text, p_request text, p_consent boolean)
returns boolean language plpgsql security definer set search_path = public as $$
declare biz uuid; ph text := regexp_replace(coalesce(p_phone,''), '\D', '', 'g');
begin
  if not coalesce(p_consent,false) then raise exception 'consent'; end if;
  if length(trim(coalesce(p_name,''))) not between 2 and 60 then raise exception 'name'; end if;
  if ph !~ '^(0[2-9]\d{7,8}|972[2-9]\d{7,8})$' then raise exception 'phone'; end if;
  if length(trim(coalesce(p_request,''))) not between 3 and 600 then raise exception 'request'; end if;
  select business_id into biz from pro_pages where slug = lower(p_slug) and published;
  if biz is null then raise exception 'not_found'; end if;
  if (select count(*) from leads where business_id = biz and phone = ph and created_at > now() - interval '1 day') >= 3 then return false; end if;
  if (select count(*) from leads where business_id = biz and created_at > now() - interval '1 day') >= 40 then return false; end if;
  insert into leads(business_id, client_name, phone, request, messages)
  values (biz, trim(p_name), ph, trim(p_request), jsonb_build_array(jsonb_build_object('r','c','t',trim(p_request),'at',now(),'src','page')));
  return true;
end $$;
revoke all on function public.page_lead(text,text,text,text,boolean) from public;
grant execute on function public.page_lead(text,text,text,text,boolean) to anon, authenticated;

-- למפת האתר: כל הדפים שפורסמו
create or replace function public.pro_pages_list() returns table(slug text, updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select slug, updated_at from pro_pages where published order by updated_at desc limit 5000;
$$;
grant execute on function public.pro_pages_list() to anon;
