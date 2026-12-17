BEGIN;
INSERT INTO auth.users(id,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
VALUES
  ('11111111-1111-4111-8111-111111111111'::uuid,'{}'::jsonb,'{}'::jsonb,pg_catalog.now(),pg_catalog.now()),
  ('22222222-2222-4222-8222-222222222222'::uuid,'{}'::jsonb,'{}'::jsonb,pg_catalog.now(),pg_catalog.now());
INSERT INTO public.accounts(id,user_id,name,account_type,opening_balance_minor,currency_code)
VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','A account','cash',100,'IRT'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','22222222-2222-4222-8222-222222222222','B account','cash',100,'IRT');
INSERT INTO public.categories(id,user_id,name,category_type,icon_key,color_token)
VALUES
  ('aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','A expense','expense','home','--chart-1'),
  ('bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb','22222222-2222-4222-8222-222222222222','B expense','expense','home','--chart-1');
INSERT INTO public.transactions(id,user_id,type,status,transaction_date,amount_minor,currency_code,account_id,category_id,idempotency_key)
VALUES
  ('aaaaaaaa-3333-4333-8333-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','expense','active',CURRENT_DATE,1,'IRT','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa','rls-a-transaction'),
  ('bbbbbbbb-4444-4444-8444-bbbbbbbbbbbb','22222222-2222-4222-8222-222222222222','expense','active',CURRENT_DATE,1,'IRT','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb','rls-b-transaction');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}',true);
DO $$
DECLARE v_rows integer;
BEGIN
  IF (SELECT pg_catalog.count(*) FROM public.profiles WHERE user_id='22222222-2222-4222-8222-222222222222')<>0 THEN RAISE EXCEPTION 'A can select B profile'; END IF;
  IF (SELECT pg_catalog.count(*) FROM public.accounts WHERE id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')<>0 THEN RAISE EXCEPTION 'A can select B account'; END IF;
  IF (SELECT pg_catalog.count(*) FROM public.categories WHERE id='bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb')<>0 THEN RAISE EXCEPTION 'A can select B category'; END IF;
  IF (SELECT pg_catalog.count(*) FROM public.transactions WHERE id='bbbbbbbb-4444-4444-8444-bbbbbbbbbbbb')<>0 THEN RAISE EXCEPTION 'A can select B transaction'; END IF;

  UPDATE public.accounts SET name='changed by A' WHERE id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows<>0 THEN RAISE EXCEPTION 'A updated B account'; END IF;
  DELETE FROM public.accounts WHERE id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows<>0 THEN RAISE EXCEPTION 'A deleted B account'; END IF;
  UPDATE public.categories SET name='changed by A' WHERE id='bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows<>0 THEN RAISE EXCEPTION 'A updated B category'; END IF;
  DELETE FROM public.categories WHERE id='bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows<>0 THEN RAISE EXCEPTION 'A deleted B category'; END IF;
  UPDATE public.profiles SET display_name='changed by A' WHERE user_id='22222222-2222-4222-8222-222222222222';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows<>0 THEN RAISE EXCEPTION 'A updated B profile'; END IF;
  BEGIN DELETE FROM public.profiles WHERE user_id='22222222-2222-4222-8222-222222222222'; RAISE EXCEPTION 'A unexpectedly deleted B profile';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN UPDATE public.transactions SET description='changed by A' WHERE id='bbbbbbbb-4444-4444-8444-bbbbbbbbbbbb'; RAISE EXCEPTION 'A unexpectedly updated B transaction';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN DELETE FROM public.transactions WHERE id='bbbbbbbb-4444-4444-8444-bbbbbbbbbbbb'; RAISE EXCEPTION 'A unexpectedly deleted B transaction';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    INSERT INTO public.accounts(user_id,name,account_type,opening_balance_minor,currency_code)
    VALUES ('22222222-2222-4222-8222-222222222222','spoof','cash',0,'IRT');
    RAISE EXCEPTION 'A unexpectedly inserted B account';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN UPDATE public.accounts SET user_id='22222222-2222-4222-8222-222222222222'
    WHERE id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    RAISE EXCEPTION 'A unexpectedly changed account owner';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END;
$$;
RESET ROLE;
SELECT 14 AS checks,14 AS passed,0 AS failed;
ROLLBACK;
