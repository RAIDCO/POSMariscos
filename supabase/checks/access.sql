-- Checks the real project from the point of view of each kind of visitor, then undoes everything:
-- the inner block always ends in an exception, so no test row or account ever stays.
-- Run it with: npm run cloud:test
do $$
declare
  store uuid := gen_random_uuid();
  stranger uuid := gen_random_uuid();
  tag text := 'check-' || gen_random_uuid();
  no_members boolean;
  n integer;
begin
  begin
    select not exists (select 1 from public.store_members) into no_members;
    insert into auth.users (id, aud, role, email)
      values (store, 'authenticated', 'authenticated', tag || '@example.invalid');
    if no_members and not exists (select 1 from public.store_members where user_id = store) then
      raise exception 'FAILED: the first account did not become the store account';
    end if;
    insert into public.store_members (user_id) values (store) on conflict do nothing;
    insert into auth.users (id, aud, role, email)
      values (stranger, 'authenticated', 'authenticated', tag || '-2@example.invalid');
    if exists (select 1 from public.store_members where user_id = stranger) then
      raise exception 'FAILED: a second account was let in';
    end if;

    -- The store account uploads a sale twice, like the program does after a lost connection.
    perform set_config('request.jwt.claims', json_build_object('sub', store, 'role', 'authenticated')::text, true);
    set local role authenticated;
    for i in 1..2 loop
      insert into public.pos_cloud_events (table_name, record_id, op, payload) values
        ('workers', tag || '-w', 'UPSERT', '{"name": "Mari"}'),
        ('sales', tag, 'UPSERT', jsonb_build_object('folio', 1, 'total_cents', 12550, 'status', 'completed',
          'worker_id', tag || '-w', 'created_at', '2026-01-01T18:00:00.000Z'))
      on conflict (table_name, record_id) do update
        set payload = excluded.payload, op = excluded.op, updated_at = excluded.updated_at;
    end loop;
    select count(*) into n from public.store_sales where id = tag and total = 125.50 and worker = 'Mari';
    if n <> 1 then raise exception 'FAILED: expected the sale once in store_sales, got %', n; end if;
    begin
      delete from public.pos_cloud_events where record_id = tag;
      raise exception 'FAILED: the store account can delete history';
    exception when insufficient_privilege then null;
    end;

    -- Another signed-in account sees nothing and cannot write.
    perform set_config('request.jwt.claims', json_build_object('sub', stranger, 'role', 'authenticated')::text, true);
    select count(*) into n from public.pos_cloud_events;
    if n <> 0 then raise exception 'FAILED: a stranger can read % rows', n; end if;
    select count(*) into n from public.store_sales;
    if n <> 0 then raise exception 'FAILED: a stranger can read % sales', n; end if;
    begin
      insert into public.pos_cloud_events (table_name, record_id, op) values ('sales', tag || '-x', 'UPSERT');
      raise exception 'FAILED: a stranger can write';
    exception when insufficient_privilege then null;
    end;

    -- Without an account there is no access at all.
    set local role anon;
    begin
      perform 1 from public.pos_cloud_events limit 1;
      raise exception 'FAILED: anyone can read without an account';
    exception when insufficient_privilege then null;
    end;

    raise exception 'undo' using errcode = 'ZZ999';
  exception when sqlstate 'ZZ999' then null;
  end;
end
$$;
