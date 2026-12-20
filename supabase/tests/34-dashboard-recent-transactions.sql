BEGIN;
INSERT INTO auth.users(id,aud,role,email,raw_app_meta_data,raw_user_meta_data)
VALUES
 ('34260000-0000-4000-8000-000000000001','authenticated','authenticated','recent-a@example.invalid','{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb),
 ('34260000-0000-4000-8000-000000000002','authenticated','authenticated','recent-b@example.invalid','{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb);

DO $$
DECLARE
  v_user_a uuid:='34260000-0000-4000-8000-000000000001';
  v_user_b uuid:='34260000-0000-4000-8000-000000000002';
  v_account uuid;
  v_usd_account uuid;
  v_transaction_ids uuid[]:='{}';
  v_transaction_id uuid;
  v_recent_ids uuid[];
  v_count integer;
  v_rejected boolean:=false;
  v_index integer;
BEGIN
  PERFORM pg_catalog.set_config('request.jwt.claims',
    '{"sub":"34260000-0000-4000-8000-000000000001","role":"authenticated","aud":"authenticated"}',true);
  v_account:=public.create_account('Recent IRT','cash','IRT','100000000',NULL);
  FOR v_index IN 1..6 LOOP
    v_transaction_id:=public.create_transaction(
      'expense',CURRENT_DATE-(7-v_index), '100','IRT',v_account,NULL,
      'Recent test '||v_index,'recent-a-'||v_index
    );
    v_transaction_ids:=pg_catalog.array_append(v_transaction_ids,v_transaction_id);
  END LOOP;
  v_usd_account:=public.create_account('Recent USD','bank','USD','1000',NULL);
  PERFORM public.create_transaction(
    'income',CURRENT_DATE,'100','USD',v_usd_account,NULL,
    'Newer non-IRT transaction','recent-a-usd'
  );

  PERFORM pg_catalog.set_config('request.jwt.claims',
    '{"sub":"34260000-0000-4000-8000-000000000002","role":"authenticated","aud":"authenticated"}',true);
  v_account:=public.create_account('Other owner','cash','IRT','1000000',NULL);
  PERFORM public.create_transaction(
    'income',CURRENT_DATE,'100','IRT',v_account,NULL,
    'Other owner transaction','recent-b-1'
  );

  PERFORM pg_catalog.set_config('request.jwt.claims',
    '{"sub":"34260000-0000-4000-8000-000000000001","role":"authenticated","aud":"authenticated"}',true);
  SELECT pg_catalog.array_agg(id ORDER BY transaction_date DESC,created_at DESC,id)
    INTO v_recent_ids
  FROM public.get_recent_transactions();
  SELECT pg_catalog.count(*) INTO v_count FROM public.get_recent_transactions();
  IF v_count<>5 THEN RAISE EXCEPTION 'expected five IRT rows, got %',v_count; END IF;
  IF v_recent_ids<>ARRAY[
    v_transaction_ids[6],v_transaction_ids[5],v_transaction_ids[4],
    v_transaction_ids[3],v_transaction_ids[2]
  ] THEN
    RAISE EXCEPTION 'recent rows were not ordered, limited, currency-filtered, or owner-scoped';
  END IF;

  PERFORM pg_catalog.set_config('request.jwt.claims','{"role":"authenticated","aud":"authenticated"}',true);
  BEGIN
    PERFORM * FROM public.get_recent_transactions();
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    v_rejected:=SQLERRM LIKE '%UNAUTHORIZED%';
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'unauthenticated recent-transaction read was accepted'; END IF;
END;
$$;
ROLLBACK;
