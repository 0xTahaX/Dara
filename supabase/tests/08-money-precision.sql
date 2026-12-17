BEGIN;
INSERT INTO auth.users(id,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
VALUES ('11111111-1111-4111-8111-111111111111'::uuid,'{}'::jsonb,'{}'::jsonb,pg_catalog.now(),pg_catalog.now());
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}',true);
DO $$
DECLARE v_account uuid; v_amount text; v_type text;
BEGIN
  v_account:=public.create_account('ETH precision','wallet','ETH','123456789012345678901234567890',NULL);
  SELECT b.balance_minor,pg_catalog.pg_typeof(b.balance_minor)::text INTO v_amount,v_type
    FROM public.get_account_balances() AS b WHERE b.account_id=v_account;
  IF v_amount<>'123456789012345678901234567890' THEN RAISE EXCEPTION 'amount changed during text round trip: %',v_amount; END IF;
  IF v_type<>'text' THEN RAISE EXCEPTION 'balance output type was % rather than text',v_type; END IF;
END;
$$;
RESET ROLE;
SELECT 2 AS checks,2 AS passed,0 AS failed;
ROLLBACK;
