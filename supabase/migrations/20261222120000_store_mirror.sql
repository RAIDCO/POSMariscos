-- Copia de la tienda en la nube.
--
-- La computadora de la tienda es la que manda: aqui solo se guarda la ultima version de cada
-- registro (pos_cloud_events) y vistas con columnas normales para consultarla. Como el registro
-- viaja completo en JSON, agregar una columna en la app nunca rompe la subida.

create table if not exists public.pos_cloud_events (
  table_name text not null,
  record_id text not null,
  terminal_id text not null default 'term-caja-1',
  op text not null check (op in ('UPSERT', 'DELETE')),
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (table_name, record_id)
);

create index if not exists pos_cloud_events_updated_idx on public.pos_cloud_events (updated_at desc);

-- ---------------------------------------------------------------------------------------------
-- Quien puede entrar: solo las cuentas de esta lista. La primera cuenta que se crea en el
-- proyecto entra sola; las demas no ven nada hasta que se agreguen a mano.
-- ---------------------------------------------------------------------------------------------

create table if not exists public.store_members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);

create schema if not exists private;

create or replace function private.is_store_member()
returns boolean
language sql
security definer
set search_path = ''
stable
as $$
  select exists (select 1 from public.store_members where user_id = (select auth.uid()))
$$;

create or replace function private.add_first_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.store_members) then
    insert into public.store_members (user_id) values (new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists on_first_store_account on auth.users;
create trigger on_first_store_account
  after insert on auth.users
  for each row execute function private.add_first_member();

-- Si la cuenta de la tienda ya existia antes de esta migracion (y es la unica), tambien entra.
insert into public.store_members (user_id)
select id from auth.users
where (select count(*) from auth.users) = 1
on conflict do nothing;

revoke execute on function private.is_store_member() from public;
revoke execute on function private.add_first_member() from public;
grant usage on schema private to authenticated;
grant execute on function private.is_store_member() to authenticated;

alter table public.pos_cloud_events enable row level security;
alter table public.store_members enable row level security;

create policy "members read" on public.pos_cloud_events
  for select to authenticated using ((select private.is_store_member()));
create policy "members insert" on public.pos_cloud_events
  for insert to authenticated with check ((select private.is_store_member()));
create policy "members update" on public.pos_cloud_events
  for update to authenticated
  using ((select private.is_store_member()))
  with check ((select private.is_store_member()));

create policy "members see themselves" on public.store_members
  for select to authenticated using (user_id = (select auth.uid()));

revoke all on public.pos_cloud_events, public.store_members from anon, authenticated;
grant select, insert, update on public.pos_cloud_events to authenticated;
grant select on public.store_members to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Vistas para consultar desde el celular o el panel de Supabase. security_invoker hace que
-- respeten los permisos de arriba.
-- ---------------------------------------------------------------------------------------------

create or replace view public.store_sales with (security_invoker = true) as
select
  s.record_id as id,
  (s.payload ->> 'folio')::integer as folio,
  (s.payload ->> 'created_at')::timestamptz as sold_at,
  s.payload ->> 'status' as status,
  s.payload ->> 'price_list' as price_list,
  round((s.payload ->> 'total_cents')::numeric / 100, 2) as total,
  w.payload ->> 'name' as worker,
  c.payload ->> 'name' as customer,
  s.payload ->> 'voided_reason' as void_reason
from public.pos_cloud_events s
left join public.pos_cloud_events w
  on w.table_name = 'workers' and w.record_id = s.payload ->> 'worker_id'
left join public.pos_cloud_events c
  on c.table_name = 'customers' and c.record_id = s.payload ->> 'customer_id'
where s.table_name = 'sales' and s.op = 'UPSERT';

create or replace view public.store_sale_items with (security_invoker = true) as
select
  i.record_id as id,
  i.payload ->> 'sale_id' as sale_id,
  p.payload ->> 'name' as product,
  round((i.payload ->> 'qty_milli')::numeric / 1000, 3) as quantity,
  p.payload ->> 'base_unit' as unit,
  round((i.payload ->> 'unit_price_cents')::numeric / 100, 2) as unit_price,
  round((i.payload ->> 'line_total_cents')::numeric / 100, 2) as line_total
from public.pos_cloud_events i
left join public.pos_cloud_events p
  on p.table_name = 'products' and p.record_id = i.payload ->> 'product_id'
where i.table_name = 'sale_items' and i.op = 'UPSERT';

create or replace view public.store_products with (security_invoker = true) as
select
  p.record_id as id,
  p.payload ->> 'name' as name,
  cat.payload ->> 'name' as category,
  f.payload ->> 'name' as fridge,
  p.payload ->> 'base_unit' as unit,
  round((p.payload ->> 'retail_price_cents')::numeric / 100, 2) as retail_price,
  round((p.payload ->> 'wholesale_price_cents')::numeric / 100, 2) as wholesale_price,
  coalesce((
    select round(sum((b.payload ->> 'remaining_qty_milli')::numeric) / 1000, 3)
    from public.pos_cloud_events b
    where b.table_name = 'batches' and b.op = 'UPSERT' and b.payload ->> 'product_id' = p.record_id
  ), 0) as stock
from public.pos_cloud_events p
left join public.pos_cloud_events cat
  on cat.table_name = 'categories' and cat.record_id = p.payload ->> 'category_id'
left join public.pos_cloud_events f
  on f.table_name = 'fridges' and f.record_id = p.payload ->> 'fridge_id'
where p.table_name = 'products' and p.op = 'UPSERT' and (p.payload ->> 'active')::integer = 1;

create or replace view public.store_stock_entries with (security_invoker = true) as
select
  b.record_id as id,
  (b.payload ->> 'received_at')::timestamptz as received_at,
  p.payload ->> 'name' as product,
  round((b.payload ->> 'initial_qty_milli')::numeric / 1000, 3) as quantity,
  round((b.payload ->> 'remaining_qty_milli')::numeric / 1000, 3) as remaining,
  round((b.payload ->> 'cost_total_cents')::numeric / 100, 2) as cost
from public.pos_cloud_events b
left join public.pos_cloud_events p
  on p.table_name = 'products' and p.record_id = b.payload ->> 'product_id'
where b.table_name = 'batches' and b.op = 'UPSERT';

create or replace view public.store_customers with (security_invoker = true) as
select
  record_id as id,
  payload ->> 'name' as name,
  payload ->> 'phone' as phone,
  round((payload ->> 'fiado_balance_cents')::numeric / 100, 2) as owes
from public.pos_cloud_events
where table_name = 'customers' and op = 'UPSERT';

create or replace view public.store_cash_cuts with (security_invoker = true) as
select
  c.record_id as id,
  w.payload ->> 'name' as worker,
  c.payload ->> 'status' as status,
  (c.payload ->> 'opened_at')::timestamptz as opened_at,
  (c.payload ->> 'closed_at')::timestamptz as closed_at,
  round((c.payload ->> 'opening_cash_cents')::numeric / 100, 2) as opening_cash,
  round((c.payload ->> 'expected_cash_cents')::numeric / 100, 2) as expected_cash,
  round((c.payload ->> 'counted_cash_cents')::numeric / 100, 2) as counted_cash
from public.pos_cloud_events c
left join public.pos_cloud_events w
  on w.table_name = 'workers' and w.record_id = c.payload ->> 'worker_id'
where c.table_name = 'cash_cuts' and c.op = 'UPSERT';

revoke all on public.store_sales, public.store_sale_items, public.store_products,
  public.store_stock_entries, public.store_customers, public.store_cash_cuts from anon, authenticated;
grant select on public.store_sales, public.store_sale_items, public.store_products,
  public.store_stock_entries, public.store_customers, public.store_cash_cuts to authenticated;
