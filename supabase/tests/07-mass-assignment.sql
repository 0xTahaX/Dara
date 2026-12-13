BEGIN;
INSERT INTO auth.users(id,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
VALUES ('11111111-1111-4111-8111-111111111111'::uuid,'{}'::jsonb,'{}'::jsonb,pg_catalog.now(),pg_catalog.now());
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}',true);
DO $$
DECLARE v_account uuid; v_category uuid; v_transaction uuid;
BEGIN
  v_account:=public.create_account('Protected','cash','IRT','100',NULL);
  v_category:=public.create_category('Protected expense','expense','home','--chart-1');
  v_transaction:=public.create_transaction('expense',CURRENT_DATE,'1','IRT',v_account,v_category,NULL,'mass-assignment-tx');
  BEGIN UPDATE public.accounts SET opening_balance_minor=999 WHERE id=v_account; RAISE EXCEPTION 'opening balance directly writable';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN UPDATE public.accounts SET user_id='22222222-2222-4222-8222-222222222222' WHERE id=v_account; RAISE EXCEPTION 'account owner directly writable';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN UPDATE public.accounts SET created_at=pg_catalog.now() WHERE id=v_account; RAISE EXCEPTION 'account timestamp directly writable';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN UPDATE public.transactions SET status='void' WHERE id=v_transaction; RAISE EXCEPTION 'transaction status directly writable';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN UPDATE public.transactions SET voided_at=pg_catalog.now() WHERE id=v_transaction; RAISE EXCEPTION 'void time directly writable';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN UPDATE public.transactions SET void_reason='spoof' WHERE id=v_transaction; RAISE EXCEPTION 'void reason directly writable';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN UPDATE public.transactions SET user_id='22222222-2222-4222-8222-222222222222' WHERE id=v_transaction; RAISE EXCEPTION 'transaction owner directly writable';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    INSERT INTO public.transactions(user_id,type,transaction_date,amount_minor,currency_code,account_id,category_id,idempotency_key)
    VALUES (auth.uid(),'income',CURRENT_DATE,1,'IRT',v_account,v_category,'mass-assignment-insert');
    RAISE EXCEPTION 'direct transaction insert unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    INSERT INTO public.accounts(user_id,name,account_type,opening_balance_minor,currency_code)
    VALUES (auth.uid(),'direct','cash',1,'IRT');
    RAISE EXCEPTION 'direct account insert unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    INSERT INTO public.profiles(user_id) VALUES (auth.uid());
    RAISE EXCEPTION 'direct profile insert unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN UPDATE public.profiles SET user_id='22222222-2222-4222-8222-222222222222' WHERE user_id=auth.uid();
    RAISE EXCEPTION 'profile owner directly writable';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END;
$$;
RESET ROLE;
SELECT 11 AS checks,11 AS passed,0 AS failed;
ROLLBACK;
