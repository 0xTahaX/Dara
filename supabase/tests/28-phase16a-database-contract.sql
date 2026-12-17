BEGIN;
INSERT INTO auth.users(id,aud,role,email,raw_app_meta_data,raw_user_meta_data)
VALUES
 ('16160000-0000-4000-8000-000000000001','authenticated','authenticated','phase16a-a@example.invalid','{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb),
 ('16160000-0000-4000-8000-000000000002','authenticated','authenticated','phase16a-b@example.invalid','{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb);

DO $$
DECLARE
  v_user_a uuid:='16160000-0000-4000-8000-000000000001';
  v_user_b uuid:='16160000-0000-4000-8000-000000000002';
  v_account uuid;
  v_report_account uuid;
  v_report_destination uuid;
  v_usd_account uuid;
  v_expense_category uuid;
  v_income_category uuid;
  v_original uuid;
  v_replacement uuid;
  v_retry uuid;
  v_tx uuid;
  v_debt uuid;
  v_month record;
  v_category record;
  v_checks integer:=0;
  v_rejected boolean;
  v_balance text;
  v_ranges jsonb;
  v_tables integer;
  v_table record;
  v_rows boolean;
BEGIN
  PERFORM pg_catalog.set_config('request.jwt.claims',
    '{"sub":"16160000-0000-4000-8000-000000000001","role":"authenticated","aud":"authenticated"}',true);
  v_account:=public.create_account('Phase 16A amendment','cash','IRT','1000000',NULL);
  v_original:=public.create_transaction('expense',pg_catalog.date_trunc('month',CURRENT_DATE)::date-2,
    '900','IRT',v_account,NULL,'original expense','phase16a-original');
  SELECT replacement_transaction_id INTO v_replacement FROM public.amend_transaction(
    v_original,'expense',pg_catalog.date_trunc('month',CURRENT_DATE)::date-1,'1200','IRT',
    v_account,NULL,NULL,NULL,'corrected expense','wrong amount','phase16a-amend-key');
  IF v_replacement IS NULL THEN RAISE EXCEPTION 'amendment returned no replacement'; END IF;
  SELECT replacement_transaction_id INTO v_retry FROM public.amend_transaction(
    v_original,'expense',pg_catalog.date_trunc('month',CURRENT_DATE)::date-1,'1200','IRT',
    v_account,NULL,NULL,NULL,'corrected expense','wrong amount','phase16a-amend-key');
  IF v_retry IS DISTINCT FROM v_replacement THEN RAISE EXCEPTION 'amend retry did not return same replacement'; END IF;
  SELECT balance_minor INTO v_balance FROM public.get_account_balances() WHERE account_id=v_account;
  IF v_balance<>'998800' THEN RAISE EXCEPTION 'amend balance should be 998800, got %',v_balance; END IF;
  IF (SELECT status FROM public.get_transactions(NULL,NULL) WHERE id=v_original)<>'void'
     OR (SELECT status FROM public.get_transactions(NULL,NULL) WHERE id=v_replacement)<>'active'
     OR (SELECT replaces_transaction_id FROM public.get_transactions(NULL,NULL) WHERE id=v_replacement) IS DISTINCT FROM v_original THEN
    RAISE EXCEPTION 'amend history/link invariant failed';
  END IF;
  IF (SELECT expense_minor FROM public.get_period_totals(
      pg_catalog.date_trunc('month',CURRENT_DATE)::date-2,
      pg_catalog.date_trunc('month',CURRENT_DATE)::date-1) WHERE currency_code='IRT')<>'1200' THEN
    RAISE EXCEPTION 'period total did not reflect replacement exactly';
  END IF;
  v_checks:=v_checks+1;

  v_rejected:=false;
  BEGIN
    PERFORM * FROM public.amend_transaction(v_original,'expense',CURRENT_DATE,'1','IRT',
      v_account,NULL,NULL,NULL,'second edit','reason','phase16a-second-amend');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_rejected:=SQLERRM LIKE '%ALREADY_VOID%'; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'already-void transaction accepted another amendment'; END IF;
  v_tx:=public.create_transaction('expense',pg_catalog.date_trunc('month',CURRENT_DATE)::date-1,'100','IRT',v_account,NULL,'overdraft probe','phase16a-overdraft-original');
  v_rejected:=false;
  BEGIN
    PERFORM * FROM public.amend_transaction(v_tx,'expense',CURRENT_DATE,'2000000','IRT',
      v_account,NULL,NULL,NULL,'overdraft replacement','reason','phase16a-overdraft-key');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_rejected:=SQLERRM LIKE '%INSUFFICIENT_FUNDS%'; END;
  IF NOT v_rejected OR NOT EXISTS(SELECT 1 FROM public.transactions WHERE id=v_tx AND status='active') THEN
    RAISE EXCEPTION 'failed overdraft amendment was not atomic';
  END IF;
  v_checks:=v_checks+1;

  v_debt:=public.create_debt('i_owe','Phase 16A linked debt','1000',NULL,NULL,NULL,NULL);
  SELECT transaction_id INTO v_tx FROM public.add_debt_payment(v_debt,'100',v_account,
    pg_catalog.date_trunc('month',CURRENT_DATE)::date-1,'phase16a-debt-pay');
  v_rejected:=false;
  BEGIN
    PERFORM * FROM public.amend_transaction(v_tx,'expense',CURRENT_DATE,'100','IRT',
      v_account,NULL,NULL,NULL,'bad linked amendment','reason','phase16a-linked-key');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_rejected:=SQLERRM LIKE '%LINKED_PAYMENT_REQUIRES_DEDICATED_FLOW%'; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'linked debt payment was amendable'; END IF;
  v_checks:=v_checks+1;

  v_report_account:=public.create_account('Phase 16A large report','cash','IRT','900000000000000000000',NULL);
  v_report_destination:=public.create_account('Phase 16A destination','wallet','IRT','0',NULL);
  v_usd_account:=public.create_account('Phase 16A USD','bank','USD','0',NULL);
  v_expense_category:=public.create_category('Phase 16A groceries','expense','shopping-bag','--chart-2');
  v_income_category:=public.create_category('Phase 16A income','income','briefcase','--chart-1');
  PERFORM public.create_transaction('income',CURRENT_DATE-2,'100000000000000000001','IRT',
    v_report_account,v_income_category,'awkward income','phase16a-report-income');
  v_tx:=public.create_transaction('expense',CURRENT_DATE-1,'33333333333333333333','IRT',
    v_report_account,v_expense_category,'awkward expense','phase16a-report-expense');
  PERFORM public.create_transaction('expense',CURRENT_DATE,'7','IRT',
    v_report_account,NULL,'uncategorized expense','phase16a-report-uncategorized');
  v_tx:=public.create_transaction('expense',CURRENT_DATE,'19','IRT',
    v_report_account,v_expense_category,'void expense','phase16a-report-void');
  PERFORM public.void_transaction(v_tx,'report fixture void');
  PERFORM public.create_transaction('income',CURRENT_DATE,'80','USD',
    v_usd_account,NULL,'non-IRT ignored','phase16a-report-usd');
  PERFORM public.create_transfer(v_report_account,v_report_destination,'10','IRT',CURRENT_DATE,
    'phase16a-report-transfer','transfer excluded');
  v_ranges:=pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
    'month','1405-09','from',pg_catalog.date_trunc('month',CURRENT_DATE)::date,'to',CURRENT_DATE));
  SELECT * INTO v_month FROM public.get_report_monthly_totals(v_ranges);
  IF v_month.month_key<>'1405-09'
     OR v_month.income_minor<>'100000000000000000001'
     OR v_month.expense_minor<>'33333333333333333340'
     OR v_month.net_minor<>'66666666666666666661' THEN
    RAISE EXCEPTION 'awkward monthly aggregate mismatch: %',pg_catalog.row_to_json(v_month);
  END IF;
  SELECT * INTO v_category FROM public.get_report_category_totals(
    pg_catalog.date_trunc('month',CURRENT_DATE)::date,CURRENT_DATE)
    WHERE category_id=v_expense_category;
  IF v_category.expense_minor<>'33333333333333333333' THEN
    RAISE EXCEPTION 'category aggregate mismatch: %',pg_catalog.row_to_json(v_category);
  END IF;
  IF (SELECT expense_minor FROM public.get_report_category_totals(
      pg_catalog.date_trunc('month',CURRENT_DATE)::date,CURRENT_DATE) WHERE category_id IS NULL)<>'7' THEN
    RAISE EXCEPTION 'uncategorized expense aggregate mismatch';
  END IF;
  v_checks:=v_checks+1;
  v_rejected:=false;
  BEGIN
    PERFORM * FROM public.get_report_monthly_totals('[{"month":"1405-09","from":"2026-12-01","to":"2026-12-31"},{"month":"1405-09","from":"2026-12-01","to":"2026-12-31"}]'::jsonb);
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_rejected:=SQLERRM LIKE '%INVALID_MONTH_RANGES%'; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'duplicate report month ranges accepted'; END IF;
  v_checks:=v_checks+1;

  -- A new user-owned public table must have an explicit direct Auth cascade.
  SELECT pg_catalog.count(*) INTO v_tables FROM pg_catalog.pg_class c
  JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
  JOIN pg_catalog.pg_attribute a ON a.attrelid=c.oid AND a.attname='user_id' AND NOT a.attisdropped
  WHERE n.nspname='public' AND c.relkind IN ('r','p');
  IF v_tables=0 THEN RAISE EXCEPTION 'user table inventory unexpectedly empty'; END IF;
  FOR v_table IN
    SELECT c.oid,c.relname,a.attnum
    FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
    JOIN pg_catalog.pg_attribute a ON a.attrelid=c.oid AND a.attname='user_id' AND NOT a.attisdropped
    WHERE n.nspname='public' AND c.relkind IN ('r','p')
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_constraint fk
      WHERE fk.conrelid=v_table.oid AND fk.contype='f'
        AND fk.confrelid='auth.users'::regclass AND fk.confdeltype='c'
        AND fk.conkey @> ARRAY[v_table.attnum]::smallint[]
    ) THEN
      RAISE EXCEPTION 'public.% user_id lacks ON DELETE CASCADE to auth.users',v_table.relname;
    END IF;
  END LOOP;
  v_checks:=v_checks+1;
  IF v_checks<>6 THEN RAISE EXCEPTION 'expected 6 pre-deletion contract groups; got %',v_checks; END IF;
END;
$$;

-- Keep a second caller's data to prove the RPC is strictly auth.uid()-scoped.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claims',
  '{"sub":"16160000-0000-4000-8000-000000000002","role":"authenticated","aud":"authenticated"}',true);
SELECT public.create_account('Phase 16A other user','cash','IRT','55',NULL);
SELECT pg_catalog.set_config('request.jwt.claims',
  '{"sub":"16160000-0000-4000-8000-000000000001","role":"authenticated","aud":"authenticated"}',true);
SELECT public.delete_my_account();
RESET ROLE;

DO $$
DECLARE
  v_user_a uuid:='16160000-0000-4000-8000-000000000001';
  v_user_b uuid:='16160000-0000-4000-8000-000000000002';
  v_table record;
  v_left boolean;
BEGIN
  IF EXISTS(SELECT 1 FROM auth.users WHERE id=v_user_a) THEN RAISE EXCEPTION 'delete_my_account left caller Auth row'; END IF;
  IF NOT EXISTS(SELECT 1 FROM auth.users WHERE id=v_user_b) THEN RAISE EXCEPTION 'delete_my_account removed another Auth row'; END IF;
  FOR v_table IN
    SELECT c.oid,c.relname
    FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
    JOIN pg_catalog.pg_attribute a ON a.attrelid=c.oid AND a.attname='user_id' AND NOT a.attisdropped
    WHERE n.nspname='public' AND c.relkind IN ('r','p')
  LOOP
    EXECUTE pg_catalog.format('SELECT EXISTS(SELECT 1 FROM %s WHERE user_id=$1)',v_table.oid::regclass)
      INTO v_left USING v_user_a;
    IF v_left THEN RAISE EXCEPTION 'delete_my_account left caller rows in public.%',v_table.relname; END IF;
  END LOOP;
  IF NOT EXISTS(SELECT 1 FROM public.accounts WHERE user_id=v_user_b AND name='Phase 16A other user') THEN
    RAISE EXCEPTION 'delete_my_account affected another user data';
  END IF;
  IF has_function_privilege('anon','public.delete_my_account()','EXECUTE')
     OR has_function_privilege('service_role','public.delete_my_account()','EXECUTE')
     OR has_function_privilege('anon','public.amend_transaction(uuid,text,date,text,text,uuid,uuid,uuid,uuid,text,text,text)','EXECUTE')
     OR has_function_privilege('anon','public.get_report_monthly_totals(jsonb)','EXECUTE')
     OR has_function_privilege('anon','public.get_report_category_totals(date,date)','EXECUTE') THEN
    RAISE EXCEPTION 'Phase 16A RPC leaked execute privilege';
  END IF;
END;
$$;
SELECT 7 AS checks,7 AS passed,0 AS failed;
ROLLBACK;
