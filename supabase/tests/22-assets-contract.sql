BEGIN;
INSERT INTO auth.users(id,aud,role,email,raw_app_meta_data,raw_user_meta_data)
VALUES
 ('12121212-1212-4212-8212-121212121212','authenticated','authenticated','phase12-assets-a@example.invalid','{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb),
 ('13131313-1313-4313-8313-131313131313','authenticated','authenticated','phase12-assets-b@example.invalid','{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb);
INSERT INTO public.assets(id,user_id,name,category,cost_basis_amount_minor)
VALUES('14141414-1414-4414-8414-141414141414','13131313-1313-4313-8313-131313131313','Other owner','other',0),
      ('15151515-1515-4515-8515-151515151515','12121212-1212-4212-8212-121212121212','Constraint fixture','other',0);
SET CONSTRAINTS public.asset_valuations_asset_currency_fk IMMEDIATE;
DO $$ DECLARE n integer:=0; BEGIN
  BEGIN INSERT INTO public.assets(user_id,name,category,cost_basis_amount_minor) VALUES('12121212-1212-4212-8212-121212121212','cash','cash',0); RAISE EXCEPTION 'cash category accepted'; EXCEPTION WHEN check_violation THEN n:=n+1; END;
  BEGIN INSERT INTO public.assets(user_id,name,category,cost_basis_amount_minor) VALUES('12121212-1212-4212-8212-121212121212','fraction','other',1.5); RAISE EXCEPTION 'fractional minor units accepted'; EXCEPTION WHEN check_violation THEN n:=n+1; END;
  BEGIN INSERT INTO public.assets(user_id,name,category,currency_code,cost_basis_amount_minor) VALUES('12121212-1212-4212-8212-121212121212','currency','other','USD',0); RAISE EXCEPTION 'non-IRT asset currency accepted'; EXCEPTION WHEN check_violation THEN n:=n+1; END;
  BEGIN INSERT INTO public.asset_valuations(user_id,asset_id,value_amount_minor,valued_on,idempotency_key) VALUES('13131313-1313-4313-8313-131313131313','15151515-1515-4515-8515-151515151515',1,CURRENT_DATE,'cross-owner-fk'); RAISE EXCEPTION 'cross-owner valuation FK accepted'; EXCEPTION WHEN foreign_key_violation THEN n:=n+1; END;
  IF n<>4 THEN RAISE EXCEPTION 'expected 4 constraint checks, got %',n; END IF;
END $$;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"12121212-1212-4212-8212-121212121212","role":"authenticated","aud":"authenticated"}',true);
DO $$
DECLARE
  v_user uuid:='12121212-1212-4212-8212-121212121212';
  v_other uuid:='13131313-1313-4313-8313-131313131313';
  v_today date:=(pg_catalog.statement_timestamp() AT TIME ZONE 'Asia/Tehran')::date;
  v_asset uuid; v_asset2 uuid; v_other_asset uuid; v_initial uuid; v_first uuid; v_second uuid; v_archived_val uuid;
  v_row record; v_retry uuid; v_error text; v_checks integer:=0; v_before text; v_after text;
  v_account uuid; v_tx_before integer; v_tx_after integer; v_count integer;
BEGIN
  v_account:=public.create_account('Asset no-ledger cash','cash','IRT','123456',NULL);
  SELECT balance_minor INTO v_before FROM public.get_account_balances() WHERE account_id=v_account;
  SELECT count(*) INTO v_tx_before FROM public.transactions WHERE user_id=v_user;

  v_asset:=public.create_asset('Manual asset','crypto','0.000000000000000001','coin','0',v_today,NULL,'0',v_today,'asset-initial-key');
  v_retry:=public.create_asset('Manual asset','crypto','0.000000000000000001','coin','0',v_today,NULL,'0',v_today,'asset-initial-key');
  IF v_asset<>v_retry THEN RAISE EXCEPTION 'asset initial valuation retry changed id'; END IF; v_checks:=v_checks+1;
  SELECT id INTO v_initial FROM public.asset_valuations WHERE user_id=v_user AND asset_id=v_asset;
  v_error:=NULL; BEGIN PERFORM public.create_asset('Changed','crypto',NULL,NULL,'0',v_today,NULL,'0',v_today,'asset-initial-key'); EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'IDEMPOTENCY_KEY_REUSED' THEN RAISE EXCEPTION 'create idempotency conflict %',v_error; END IF; v_checks:=v_checks+1;

  v_first:=public.add_asset_valuation(v_asset,'99999999999999999999999999999999999999',v_today+1,'same day first','asset-value-first');
  v_second:=public.add_asset_valuation(v_asset,'300',v_today+1,'same day second','asset-value-second');
  SELECT * INTO v_row FROM public.get_assets(false) WHERE asset_id=v_asset;
  IF v_row.latest_valuation_id<>v_second OR v_row.latest_value_amount_minor<>'300'
    OR v_row.quantity<>'0.000000000000000001' THEN RAISE EXCEPTION 'latest valuation/tie or quantity serialization wrong: %',row_to_json(v_row); END IF; v_checks:=v_checks+1;
  v_retry:=public.add_asset_valuation(v_asset,'300',v_today+1,'same day second','asset-value-second');
  IF v_retry<>v_second THEN RAISE EXCEPTION 'valuation idempotency retry changed id'; END IF; v_checks:=v_checks+1;
  v_error:=NULL; BEGIN PERFORM public.add_asset_valuation(v_asset,'301',v_today+1,'conflict','asset-value-second'); EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'IDEMPOTENCY_KEY_REUSED' THEN RAISE EXCEPTION 'valuation idempotency conflict %',v_error; END IF; v_checks:=v_checks+1;
  v_error:=NULL; BEGIN PERFORM public.add_asset_valuation(v_asset,'1',v_today+2,NULL,'asset-future-invalid'); EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'INVALID_VALUATION_DATE' THEN RAISE EXCEPTION 'future tolerance rejected wrong date %',v_error; END IF; v_checks:=v_checks+1;
  v_error:=NULL; BEGIN PERFORM public.create_asset('Future opened','other',NULL,NULL,'0',v_today+1,NULL,'1',v_today,'asset-future-open'); EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'INVALID_OPENED_DATE' THEN RAISE EXCEPTION 'future opened_on accepted %',v_error; END IF; v_checks:=v_checks+1;

  PERFORM public.void_asset_valuation(v_second,'corrected entry');
  SELECT * INTO v_row FROM public.get_assets(false) WHERE asset_id=v_asset;
  IF v_row.latest_valuation_id<>v_first OR v_row.latest_value_amount_minor<>'99999999999999999999999999999999999999'
    OR jsonb_array_length(v_row.valuations)<>3 THEN RAISE EXCEPTION 'void did not preserve history/fallback'; END IF; v_checks:=v_checks+1;
  v_error:=NULL; BEGIN PERFORM public.void_asset_valuation(v_second,'again'); EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'ALREADY_VOID' THEN RAISE EXCEPTION 'repeat void code %',v_error; END IF; v_checks:=v_checks+1;
  PERFORM public.void_asset_valuation(v_first,'corrected entry');
  v_error:=NULL; BEGIN PERFORM public.void_asset_valuation(v_initial,'last one'); EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'LAST_ACTIVE_VALUATION' THEN RAISE EXCEPTION 'last active valuation void allowed: %',v_error; END IF; v_checks:=v_checks+1;
  IF (SELECT status FROM public.asset_valuations WHERE id=v_initial)<>'active' THEN RAISE EXCEPTION 'last active row changed'; END IF; v_checks:=v_checks+1;

  -- Zero cost basis remains editable, informational quantity/unit do not create ledger activity.
  PERFORM public.update_asset_details(v_asset,'Renamed','investment','2.5','shares','0',v_today,'updated');
  SELECT * INTO v_row FROM public.get_assets(false) WHERE asset_id=v_asset;
  IF v_row.name<>'Renamed' OR v_row.cost_basis_amount_minor<>'0' OR v_row.quantity<>'2.5' THEN RAISE EXCEPTION 'asset edit/zero cost failed'; END IF; v_checks:=v_checks+1;
  SELECT balance_minor INTO v_after FROM public.get_account_balances() WHERE account_id=v_account;
  SELECT count(*) INTO v_tx_after FROM public.transactions WHERE user_id=v_user;
  IF v_before IS DISTINCT FROM v_after OR v_tx_before<>v_tx_after THEN RAISE EXCEPTION 'asset operation changed ledger/balance'; END IF; v_checks:=v_checks+1;

  v_asset2:=public.create_asset('Archive target','other',NULL,NULL,'0',v_today,NULL,'10',v_today,'asset-archive-key');
  PERFORM public.archive_asset(v_asset2,'no longer held');
  v_error:=NULL; BEGIN PERFORM public.update_asset_details(v_asset2,'x','other',NULL,NULL,'0',v_today,NULL); EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'ASSET_ARCHIVED' THEN RAISE EXCEPTION 'archived asset edit accepted %',v_error; END IF; v_checks:=v_checks+1;
  v_error:=NULL; BEGIN PERFORM public.add_asset_valuation(v_asset2,'11',v_today,NULL,'archived-value-key'); EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'ASSET_ARCHIVED' THEN RAISE EXCEPTION 'archived asset valued %',v_error; END IF; v_checks:=v_checks+1;
  IF (SELECT count(*) FROM public.get_assets(false) WHERE asset_id=v_asset2)<>0
    OR (SELECT count(*) FROM public.get_assets(true) WHERE asset_id=v_asset2 AND is_archived)<>1 THEN RAISE EXCEPTION 'archive inclusion behavior wrong'; END IF; v_checks:=v_checks+1;
  SELECT id INTO v_archived_val FROM public.asset_valuations WHERE user_id=v_user AND asset_id=v_asset2;
  v_error:=NULL; BEGIN PERFORM public.void_asset_valuation(v_archived_val,'archived history is immutable'); EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'ASSET_ARCHIVED' THEN RAISE EXCEPTION 'archived valuation void accepted %',v_error; END IF; v_checks:=v_checks+1;

  v_other_asset:='14141414-1414-4414-8414-141414141414';
  IF (SELECT count(*) FROM public.get_assets(true) WHERE asset_id=v_other_asset)<>0 THEN RAISE EXCEPTION 'cross-owner asset visible'; END IF; v_checks:=v_checks+1;
  v_error:=NULL; BEGIN PERFORM public.update_asset_details(v_other_asset,'x','other',NULL,NULL,'0',v_today,NULL); EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'ASSET_NOT_FOUND' THEN RAISE EXCEPTION 'cross-owner RPC did not reject: %',v_error; END IF; v_checks:=v_checks+1;

  BEGIN UPDATE public.assets SET name='direct write' WHERE id=v_asset; RAISE EXCEPTION 'direct asset update allowed'; EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;
  BEGIN UPDATE public.assets SET user_id=v_other WHERE id=v_asset; RAISE EXCEPTION 'user_id mutation allowed'; EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;
  BEGIN DELETE FROM public.assets WHERE id=v_asset; RAISE EXCEPTION 'direct asset delete allowed'; EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;
  BEGIN UPDATE public.asset_valuations SET status='void' WHERE id=v_initial; RAISE EXCEPTION 'direct valuation update allowed'; EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;
  BEGIN DELETE FROM public.asset_valuations WHERE id=v_initial; RAISE EXCEPTION 'direct valuation delete allowed'; EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;
  BEGIN INSERT INTO public.assets(user_id,name,category,cost_basis_amount_minor) VALUES(v_user,'direct insert','other',0); RAISE EXCEPTION 'direct asset insert allowed'; EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;
  BEGIN INSERT INTO public.asset_valuations(user_id,asset_id,value_amount_minor,valued_on,idempotency_key) VALUES(v_user,v_asset,1,v_today,'direct valuation insert'); RAISE EXCEPTION 'direct valuation insert allowed'; EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;

  IF v_checks<>26 THEN RAISE EXCEPTION 'expected 26 asset contract checks; got %',v_checks; END IF;
END $$;
RESET ROLE;
SELECT 26 AS checks,26 AS passed,0 AS failed;
ROLLBACK;
