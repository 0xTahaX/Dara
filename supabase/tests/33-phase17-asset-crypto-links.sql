-- Requires the Phase 17 Development migration. Every fixture is synthetic and rolled back.
BEGIN;
DO $phase17_setup$
DECLARE
  v_user_a uuid:=pg_catalog.gen_random_uuid();
  v_user_b uuid:=pg_catalog.gen_random_uuid();
  v_email_a text:='phase17-crypto-20261207-a83f-a@example.invalid';
  v_email_b text:='phase17-crypto-20261207-a83f-b@example.invalid';
  v_today date:=(pg_catalog.statement_timestamp() AT TIME ZONE 'Asia/Tehran')::date;
  v_asset uuid;
  v_symbol text;
  v_error text;
  v_checks integer:=0;
BEGIN
  INSERT INTO auth.users(id,aud,role,email,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
  VALUES
    (v_user_a,'authenticated','authenticated',v_email_a,'{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb,pg_catalog.now(),pg_catalog.now()),
    (v_user_b,'authenticated','authenticated',v_email_b,'{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb,pg_catalog.now(),pg_catalog.now());

  PERFORM pg_catalog.set_config('request.jwt.claim.sub',v_user_a::text,true);
  PERFORM pg_catalog.set_config('request.jwt.claims',pg_catalog.jsonb_build_object(
    'sub',v_user_a,'role','authenticated','aud','authenticated')::text,true);
  v_asset:=public.create_asset(
    'Phase 17 synthetic crypto asset','crypto',NULL,NULL,'0',NULL,
    'rollback-only SQL smoke fixture','1',v_today,
    'phase17-crypto-20261207-a83f-'||pg_catalog.gen_random_uuid()::text
  );
  PERFORM public.set_asset_market_symbol(v_asset,'nobitex:btc-rls','IRT');
  PERFORM public.set_asset_market_symbol(v_asset,'nobitex:eth-rls','IRT');
  PERFORM public.set_asset_market_symbol(v_asset,'nobitex:usdt-rls','IRT');
  SELECT market_symbol INTO v_symbol
    FROM public.get_asset_market_symbols() WHERE asset_id=v_asset;
  IF v_symbol IS DISTINCT FROM 'nobitex:usdt-rls' THEN
    RAISE EXCEPTION 'valid Nobitex allowlist symbols did not save';
  END IF;
  v_checks:=v_checks+1;

  v_error:=NULL;
  BEGIN
    PERFORM public.set_asset_market_symbol(v_asset,'nobitex:unknown-rls','IRT');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    v_error:=SQLERRM;
  END;
  IF v_error IS DISTINCT FROM 'INVALID_MARKET_SYMBOL' THEN
    RAISE EXCEPTION 'unknown symbol returned %, expected INVALID_MARKET_SYMBOL',v_error;
  END IF;
  v_checks:=v_checks+1;

  PERFORM pg_catalog.set_config('request.jwt.claim.sub',v_user_b::text,true);
  PERFORM pg_catalog.set_config('request.jwt.claims',pg_catalog.jsonb_build_object(
    'sub',v_user_b,'role','authenticated','aud','authenticated')::text,true);
  v_error:=NULL;
  BEGIN
    PERFORM public.set_asset_market_symbol(v_asset,'nobitex:btc-rls','IRT');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    v_error:=SQLERRM;
  END;
  IF v_error IS DISTINCT FROM 'ASSET_NOT_FOUND' THEN
    RAISE EXCEPTION 'cross-owner call returned %, expected ASSET_NOT_FOUND',v_error;
  END IF;
  v_checks:=v_checks+1;

  PERFORM pg_catalog.set_config('request.jwt.claim.sub',v_user_a::text,true);
  PERFORM pg_catalog.set_config('request.jwt.claims',pg_catalog.jsonb_build_object(
    'sub',v_user_a,'role','authenticated','aud','authenticated')::text,true);
  SELECT market_symbol INTO v_symbol
    FROM public.get_asset_market_symbols() WHERE asset_id=v_asset;
  IF v_symbol IS DISTINCT FROM 'nobitex:usdt-rls' THEN
    RAISE EXCEPTION 'user B changed user A synthetic asset';
  END IF;
  v_checks:=v_checks+1;
  IF v_checks<>4 THEN RAISE EXCEPTION 'expected 4 Phase 17 assertions, got %',v_checks; END IF;
END;
$phase17_setup$;
SELECT 4 AS checks,4 AS passed,0 AS failed;
ROLLBACK;
