-- Phase 16-B cross-owner runtime smoke matrix for Phase 16-A ledger/report APIs.
-- Synthetic Auth users and all fixture writes are transaction-local; always ROLLBACK.
-- This focused file does not replace the required all-64-RPC cross-owner matrix.
BEGIN;
INSERT INTO auth.users(id,aud,role,email,raw_app_meta_data,raw_user_meta_data)
VALUES
  ('1616c000-0000-4000-8000-000000000001','authenticated','authenticated','phase16c-a@example.invalid','{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb),
  ('1616c000-0000-4000-8000-000000000002','authenticated','authenticated','phase16c-b@example.invalid','{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb);

SET LOCAL ROLE authenticated;
DO $$
DECLARE
  v_user_a uuid := '1616c000-0000-4000-8000-000000000001';
  v_user_b uuid := '1616c000-0000-4000-8000-000000000002';
  v_account_a uuid;
  v_account_a2 uuid;
  v_category_a uuid;
  v_transaction_a uuid;
  v_rejected boolean;
  v_checks integer := 0;
  v_balance text;
BEGIN
  PERFORM pg_catalog.set_config('request.jwt.claims',
    '{"sub":"1616c000-0000-4000-8000-000000000001","role":"authenticated","aud":"authenticated"}',true);
  v_account_a := public.create_account('Matrix owner A','cash','IRT','10000',NULL);
  v_account_a2 := public.create_account('Matrix owner A second','wallet','IRT','0',NULL);
  v_category_a := public.create_category('Matrix owner A expense','expense','shopping-bag','--chart-2');
  v_transaction_a := public.create_transaction(
    'expense',CURRENT_DATE,'100','IRT',v_account_a,v_category_a,'owner A fixture','phase16c-owner-a-transaction');
  v_checks := v_checks + 1;

  PERFORM pg_catalog.set_config('request.jwt.claims',
    '{"sub":"1616c000-0000-4000-8000-000000000002","role":"authenticated","aud":"authenticated"}',true);

  IF EXISTS (SELECT 1 FROM public.get_transactions(NULL,NULL) WHERE id=v_transaction_a) THEN
    RAISE EXCEPTION 'owner B can read owner A transaction via get_transactions';
  END IF;
  v_checks := v_checks + 1;
  IF EXISTS (SELECT 1 FROM public.get_account_balances() WHERE account_id IN (v_account_a,v_account_a2)) THEN
    RAISE EXCEPTION 'owner B can read owner A balances';
  END IF;
  v_checks := v_checks + 1;
  IF EXISTS (SELECT 1 FROM public.get_period_totals(CURRENT_DATE,CURRENT_DATE) WHERE currency_code='IRT') THEN
    RAISE EXCEPTION 'owner B can read owner A period totals';
  END IF;
  v_checks := v_checks + 1;
  IF EXISTS (SELECT 1 FROM public.get_report_category_totals(CURRENT_DATE,CURRENT_DATE)) THEN
    RAISE EXCEPTION 'owner B can read owner A category aggregates';
  END IF;
  v_checks := v_checks + 1;
  IF EXISTS (
    SELECT 1 FROM public.get_report_monthly_totals(pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object('month','1405-09','from',CURRENT_DATE,'to',CURRENT_DATE)))
    WHERE income_minor <> '0' OR expense_minor <> '0' OR net_minor <> '0'
  ) THEN RAISE EXCEPTION 'owner B can read owner A monthly aggregates'; END IF;
  v_checks := v_checks + 1;
  IF EXISTS (
    SELECT 1 FROM public.get_report_activity_flags(CURRENT_DATE,CURRENT_DATE)
    WHERE has_active_irt_transactions OR has_non_irt_transactions
  ) THEN RAISE EXCEPTION 'owner B activity flags include owner A activity'; END IF;
  v_checks := v_checks + 1;
  IF EXISTS (SELECT 1 FROM public.accounts WHERE user_id=v_user_a)
     OR EXISTS (SELECT 1 FROM public.categories WHERE user_id=v_user_a)
     OR EXISTS (SELECT 1 FROM public.transactions WHERE user_id=v_user_a) THEN
    RAISE EXCEPTION 'owner B direct SELECT sees owner A rows';
  END IF;
  v_checks := v_checks + 1;

  v_rejected := false;
  BEGIN
    PERFORM public.create_transaction('expense',CURRENT_DATE,'1','IRT',v_account_a,v_category_a,
      'cross-owner account reference','phase16c-cross-owner-create');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_rejected := SQLERRM='ACCOUNT_NOT_FOUND';
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'create_transaction accepted owner A account'; END IF;
  v_checks := v_checks + 1;

  v_rejected := false;
  BEGIN
    PERFORM public.create_transfer(v_account_a,v_account_a2,'1','IRT',CURRENT_DATE,
      'phase16c-cross-owner-transfer','cross-owner transfer');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_rejected := SQLERRM='ACCOUNT_NOT_FOUND';
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'create_transfer accepted owner A accounts'; END IF;
  v_checks := v_checks + 1;

  v_rejected := false;
  BEGIN
    PERFORM public.void_transaction(v_transaction_a,'cross-owner void');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_rejected := SQLERRM='TRANSACTION_NOT_FOUND';
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'void_transaction accepted owner A transaction'; END IF;
  v_checks := v_checks + 1;

  v_rejected := false;
  BEGIN
    PERFORM * FROM public.amend_transaction(v_transaction_a,'expense',CURRENT_DATE,'1','IRT',
      v_account_a,v_category_a,NULL,NULL,'cross-owner amend','test','phase16c-cross-owner-amend');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_rejected := SQLERRM='TRANSACTION_NOT_FOUND';
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'amend_transaction accepted owner A transaction'; END IF;
  v_checks := v_checks + 1;

  PERFORM pg_catalog.set_config('request.jwt.claims',
    '{"sub":"1616c000-0000-4000-8000-000000000001","role":"authenticated","aud":"authenticated"}',true);
  IF NOT EXISTS (SELECT 1 FROM public.get_transactions(NULL,NULL)
                 WHERE id=v_transaction_a AND status='active') THEN
    RAISE EXCEPTION 'owner B mutation attempt changed owner A transaction';
  END IF;
  SELECT balance_minor INTO v_balance FROM public.get_account_balances() WHERE account_id=v_account_a;
  IF v_balance <> '9900' THEN RAISE EXCEPTION 'owner B mutation attempt changed owner A balance: %',v_balance; END IF;
  v_checks := v_checks + 1;

  IF v_checks <> 13 THEN RAISE EXCEPTION 'expected 13 focused matrix assertions, got %',v_checks; END IF;
END;
$$;
RESET ROLE;
SELECT 'phase16b_cross_owner_core' AS test_name, 11 AS checks, 11 AS passed, 0 AS failed;
ROLLBACK;
