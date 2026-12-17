BEGIN;
INSERT INTO auth.users(id,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
VALUES ('11111111-1111-4111-8111-111111111111'::uuid,'{}'::jsonb,'{}'::jsonb,pg_catalog.now(),pg_catalog.now());
INSERT INTO public.accounts(id,user_id,name,account_type,opening_balance_minor,currency_code)
VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','Cascade test','cash',100,'IRT');
INSERT INTO public.categories(id,user_id,name,category_type,icon_key,color_token)
VALUES ('aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','Cascade expense','expense','home','--chart-1');
INSERT INTO public.transactions(user_id,type,transaction_date,amount_minor,currency_code,account_id,category_id,idempotency_key)
VALUES ('11111111-1111-4111-8111-111111111111','expense',CURRENT_DATE,1,'IRT','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa','user-cascade-test');
DELETE FROM auth.users WHERE id='11111111-1111-4111-8111-111111111111';
DO $$
BEGIN
  IF EXISTS(SELECT 1 FROM public.profiles WHERE user_id='11111111-1111-4111-8111-111111111111')
     OR EXISTS(SELECT 1 FROM public.accounts WHERE user_id='11111111-1111-4111-8111-111111111111')
     OR EXISTS(SELECT 1 FROM public.categories WHERE user_id='11111111-1111-4111-8111-111111111111')
     OR EXISTS(SELECT 1 FROM public.transactions WHERE user_id='11111111-1111-4111-8111-111111111111') THEN
    RAISE EXCEPTION 'auth user deletion did not cascade only that user data';
  END IF;
END;
$$;
SELECT 1 AS checks,1 AS passed,0 AS failed;
ROLLBACK;
