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
SET CONSTRAINTS ALL IMMEDIATE;
DO $$
DECLARE v_passed integer := 0;
BEGIN
  BEGIN
    INSERT INTO public.transactions(user_id,type,transaction_date,amount_minor,currency_code,account_id,category_id,idempotency_key)
    VALUES ('11111111-1111-4111-8111-111111111111','expense',CURRENT_DATE,1,'IRT','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa','cross-user-account');
    RAISE EXCEPTION 'cross-user account reference unexpectedly succeeded';
  EXCEPTION WHEN foreign_key_violation THEN v_passed := v_passed + 1; END;
  BEGIN
    INSERT INTO public.transactions(user_id,type,transaction_date,amount_minor,currency_code,account_id,category_id,idempotency_key)
    VALUES ('11111111-1111-4111-8111-111111111111','expense',CURRENT_DATE,1,'IRT','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb','cross-user-category');
    RAISE EXCEPTION 'cross-user category reference unexpectedly succeeded';
  EXCEPTION WHEN foreign_key_violation THEN v_passed := v_passed + 1; END;
  IF v_passed<>2 THEN RAISE EXCEPTION 'expected two composite-FK rejections; observed %',v_passed; END IF;
END;
$$;
SELECT 2 AS checks,2 AS passed,0 AS failed;
ROLLBACK;
