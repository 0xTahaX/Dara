BEGIN;
INSERT INTO auth.users(id,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
VALUES ('11111111-1111-4111-8111-111111111111'::uuid,'{}'::jsonb,'{}'::jsonb,pg_catalog.now(),pg_catalog.now());
INSERT INTO public.accounts(id,user_id,name,account_type,opening_balance_minor,currency_code)
VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','IRT','cash',100,'IRT'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','11111111-1111-4111-8111-111111111111','USD','bank',100,'USD');
INSERT INTO public.categories(id,user_id,name,category_type,icon_key,color_token)
VALUES
  ('aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','Expense','expense','home','--chart-1'),
  ('aaaaaaaa-2222-4222-8222-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','Income','income','briefcase','--chart-2');
SET CONSTRAINTS ALL IMMEDIATE;
DO $$
DECLARE v_passed integer := 0;
BEGIN
  BEGIN
    INSERT INTO public.transactions(user_id,type,transaction_date,amount_minor,currency_code,account_id,category_id,idempotency_key)
    VALUES ('11111111-1111-4111-8111-111111111111','expense',CURRENT_DATE,-1,'IRT','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa','constraint-negative');
    RAISE EXCEPTION 'negative amount unexpectedly accepted';
  EXCEPTION WHEN check_violation THEN v_passed:=v_passed+1; END;
  BEGIN
    INSERT INTO public.transactions(user_id,type,transaction_date,amount_minor,currency_code,account_id,category_id,idempotency_key)
    VALUES ('11111111-1111-4111-8111-111111111111','expense',CURRENT_DATE,0,'IRT','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa','constraint-zero');
    RAISE EXCEPTION 'zero amount unexpectedly accepted';
  EXCEPTION WHEN check_violation THEN v_passed:=v_passed+1; END;
  BEGIN
    INSERT INTO public.transactions(user_id,type,transaction_date,amount_minor,currency_code,account_id,category_id,idempotency_key)
    VALUES ('11111111-1111-4111-8111-111111111111','expense',CURRENT_DATE,1.5,'IRT','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa','constraint-fraction');
    RAISE EXCEPTION 'fractional amount unexpectedly accepted';
  EXCEPTION WHEN check_violation THEN v_passed:=v_passed+1; END;
  BEGIN
    INSERT INTO public.transactions(user_id,type,transaction_date,amount_minor,currency_code,account_id,category_id,idempotency_key)
    VALUES ('11111111-1111-4111-8111-111111111111','expense',CURRENT_DATE,1,'XXX','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa','constraint-currency');
    RAISE EXCEPTION 'unknown currency unexpectedly accepted';
  EXCEPTION WHEN check_violation THEN v_passed:=v_passed+1; END;
  BEGIN
    INSERT INTO public.transactions(user_id,type,transaction_date,amount_minor,currency_code,from_account_id,to_account_id,idempotency_key)
    VALUES ('11111111-1111-4111-8111-111111111111','transfer',CURRENT_DATE,1,'IRT','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','constraint-same-transfer');
    RAISE EXCEPTION 'same-account transfer unexpectedly accepted';
  EXCEPTION WHEN check_violation THEN v_passed:=v_passed+1; END;
  BEGIN
    INSERT INTO public.transactions(user_id,type,transaction_date,amount_minor,currency_code,from_account_id,to_account_id,idempotency_key)
    VALUES ('11111111-1111-4111-8111-111111111111','transfer',CURRENT_DATE,1,'IRT','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','cccccccc-cccc-4ccc-8ccc-cccccccccccc','constraint-cross-currency');
    RAISE EXCEPTION 'cross-currency transfer unexpectedly accepted';
  EXCEPTION WHEN foreign_key_violation THEN v_passed:=v_passed+1; END;
  BEGIN
    INSERT INTO public.transactions(user_id,type,transaction_date,amount_minor,currency_code,account_id,category_id,to_account_id,idempotency_key)
    VALUES ('11111111-1111-4111-8111-111111111111','income',CURRENT_DATE,1,'IRT','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','aaaaaaaa-2222-4222-8222-aaaaaaaaaaaa','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','constraint-wrong-shape');
    RAISE EXCEPTION 'income with transfer destination unexpectedly accepted';
  EXCEPTION WHEN check_violation THEN v_passed:=v_passed+1; END;
  BEGIN
    INSERT INTO public.transactions(user_id,type,status,transaction_date,amount_minor,currency_code,account_id,category_id,voided_at,idempotency_key)
    VALUES ('11111111-1111-4111-8111-111111111111','expense','active',CURRENT_DATE,1,'IRT','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa',pg_catalog.now(),'constraint-active-voided');
    RAISE EXCEPTION 'active transaction with void timestamp unexpectedly accepted';
  EXCEPTION WHEN check_violation THEN v_passed:=v_passed+1; END;
  BEGIN
    INSERT INTO public.transactions(user_id,type,status,transaction_date,amount_minor,currency_code,account_id,category_id,void_reason,idempotency_key)
    VALUES ('11111111-1111-4111-8111-111111111111','expense','void',CURRENT_DATE,1,'IRT','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa','missing time','constraint-void-no-time');
    RAISE EXCEPTION 'void transaction without timestamp unexpectedly accepted';
  EXCEPTION WHEN check_violation THEN v_passed:=v_passed+1; END;
  BEGIN
    INSERT INTO public.accounts(user_id,name,account_type,opening_balance_minor,currency_code)
    VALUES ('11111111-1111-4111-8111-111111111111','negative opening','cash',-1,'IRT');
    RAISE EXCEPTION 'negative opening balance unexpectedly accepted';
  EXCEPTION WHEN check_violation THEN v_passed:=v_passed+1; END;
  BEGIN
    INSERT INTO public.accounts(user_id,name,account_type,opening_balance_minor,currency_code)
    VALUES ('11111111-1111-4111-8111-111111111111','fractional opening','cash',1.5,'IRT');
    RAISE EXCEPTION 'fractional opening balance unexpectedly accepted';
  EXCEPTION WHEN check_violation THEN v_passed:=v_passed+1; END;
  IF v_passed<>11 THEN RAISE EXCEPTION 'expected 11 constraint rejections; observed %',v_passed; END IF;
END;
$$;
SELECT 11 AS checks,11 AS passed,0 AS failed;
ROLLBACK;
