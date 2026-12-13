BEGIN;
INSERT INTO auth.users(id,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
VALUES ('11111111-1111-4111-8111-111111111111'::uuid,'{}'::jsonb,'{}'::jsonb,pg_catalog.now(),pg_catalog.now());
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}',true);
DO $$
DECLARE
  v_checks integer := 0;
  v_a uuid;
  v_b uuid;
  v_usd uuid;
  v_income_category uuid;
  v_expense_category uuid;
  v_income uuid;
  v_expense uuid;
  v_transfer uuid;
  v_retry uuid;
  v_balance text;
  v_income_total text;
  v_expense_total text;
  v_net_total text;
  v_total numeric;
  v_count integer;
BEGIN
  v_a := public.create_account('Cash A','cash','IRT','1000',NULL);
  v_b := public.create_account('Cash B','wallet','IRT','250',NULL);
  v_usd := public.create_account('USD','bank','USD','1000',NULL);
  v_income_category := public.create_category('RPC income','income','briefcase','--chart-1');
  v_expense_category := public.create_category('RPC expense','expense','home','--chart-2');
  v_income := public.create_transaction('income',CURRENT_DATE,'500','IRT',v_a,v_income_category,'salary','logic-income-1');
  v_expense := public.create_transaction('expense',CURRENT_DATE,'200','IRT',v_a,v_expense_category,'shop','logic-expense-1');
  v_transfer := public.create_transfer(v_a,v_b,'100','IRT',CURRENT_DATE,'logic-transfer-1','move');

  SELECT balance_minor INTO v_balance FROM public.get_account_balances() WHERE account_id=v_a;
  IF v_balance<>'1200' THEN RAISE EXCEPTION 'account A balance was %',v_balance; END IF; v_checks:=v_checks+1;
  SELECT balance_minor INTO v_balance FROM public.get_account_balances() WHERE account_id=v_b;
  IF v_balance<>'350' THEN RAISE EXCEPTION 'account B balance was %',v_balance; END IF; v_checks:=v_checks+1;
  SELECT pg_catalog.sum(balance_minor::numeric) INTO v_total FROM public.get_account_balances() WHERE currency_code='IRT';
  IF v_total<>1550 THEN RAISE EXCEPTION 'transfer did not conserve total balance: %',v_total; END IF; v_checks:=v_checks+1;
  SELECT income_minor,expense_minor,net_minor INTO v_income_total,v_expense_total,v_net_total
    FROM public.get_period_totals(CURRENT_DATE,CURRENT_DATE) WHERE currency_code='IRT';
  IF v_income_total<>'500' OR v_expense_total<>'200' OR v_net_total<>'300' THEN
    RAISE EXCEPTION 'period totals included transfer or were incorrect';
  END IF; v_checks:=v_checks+1;

  BEGIN PERFORM public.create_transaction('expense',CURRENT_DATE,'2000','IRT',v_a,v_expense_category,NULL,'logic-overdraft-expense');
    RAISE EXCEPTION 'expected expense overdraft rejection';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN IF SQLERRM<>'INSUFFICIENT_FUNDS' THEN RAISE; END IF; v_checks:=v_checks+1; END;
  BEGIN PERFORM public.create_transfer(v_b,v_a,'2000','IRT',CURRENT_DATE,'logic-overdraft-transfer',NULL);
    RAISE EXCEPTION 'expected transfer overdraft rejection';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN IF SQLERRM<>'INSUFFICIENT_FUNDS' THEN RAISE; END IF; v_checks:=v_checks+1; END;
  BEGIN PERFORM public.create_transfer(v_a,v_usd,'1','IRT',CURRENT_DATE,'logic-cross-currency',NULL);
    RAISE EXCEPTION 'expected currency mismatch rejection';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN IF SQLERRM<>'CROSS_CURRENCY_TRANSFER_UNSUPPORTED' THEN RAISE; END IF; v_checks:=v_checks+1; END;
  BEGIN PERFORM public.create_transfer(v_a,v_a,'1','IRT',CURRENT_DATE,'logic-same-account',NULL);
    RAISE EXCEPTION 'expected same-account rejection';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN IF SQLERRM<>'TRANSFER_SAME_ACCOUNT' THEN RAISE; END IF; v_checks:=v_checks+1; END;
  BEGIN PERFORM public.create_transaction('expense',CURRENT_DATE,'1','USD',v_a,v_expense_category,NULL,'logic-currency-mismatch');
    RAISE EXCEPTION 'expected account currency rejection';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN IF SQLERRM<>'CURRENCY_MISMATCH' THEN RAISE; END IF; v_checks:=v_checks+1; END;
  BEGIN PERFORM public.create_transaction('expense',CURRENT_DATE,'-1','IRT',v_a,v_expense_category,NULL,'logic-negative');
    RAISE EXCEPTION 'expected negative amount rejection';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN IF SQLERRM<>'INVALID_AMOUNT' THEN RAISE; END IF; v_checks:=v_checks+1; END;
  BEGIN PERFORM public.create_transaction('expense',CURRENT_DATE,'0','IRT',v_a,v_expense_category,NULL,'logic-zero');
    RAISE EXCEPTION 'expected zero amount rejection';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN IF SQLERRM<>'INVALID_AMOUNT' THEN RAISE; END IF; v_checks:=v_checks+1; END;
  BEGIN PERFORM public.create_transaction('expense',CURRENT_DATE,'1.5','IRT',v_a,v_expense_category,NULL,'logic-fraction');
    RAISE EXCEPTION 'expected fractional amount rejection';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN IF SQLERRM<>'INVALID_AMOUNT' THEN RAISE; END IF; v_checks:=v_checks+1; END;

  v_retry := public.create_transaction('income',CURRENT_DATE,'500','IRT',v_a,v_income_category,'salary','logic-income-1');
  IF v_retry<>v_income THEN RAISE EXCEPTION 'idempotent retry returned a different transaction'; END IF; v_checks:=v_checks+1;
  SELECT pg_catalog.count(*) INTO v_count FROM public.get_transactions(CURRENT_DATE,CURRENT_DATE)
    WHERE type='income' AND amount_minor='500' AND account_id=v_a;
  IF v_count<>1 THEN RAISE EXCEPTION 'idempotency retry created % matching income rows',v_count; END IF; v_checks:=v_checks+1;
  BEGIN PERFORM public.create_transaction('income',CURRENT_DATE,'501','IRT',v_a,v_income_category,'salary','logic-income-1');
    RAISE EXCEPTION 'expected duplicate-key payload conflict';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN IF SQLERRM<>'DUPLICATE_TRANSACTION_ID' THEN RAISE; END IF; v_checks:=v_checks+1; END;

  PERFORM public.void_transaction(v_expense,'test correction');
  SELECT balance_minor INTO v_balance FROM public.get_account_balances() WHERE account_id=v_a;
  IF v_balance<>'1400' THEN RAISE EXCEPTION 'void did not restore balance: %',v_balance; END IF; v_checks:=v_checks+1;
  SELECT income_minor,expense_minor,net_minor INTO v_income_total,v_expense_total,v_net_total
    FROM public.get_period_totals(CURRENT_DATE,CURRENT_DATE) WHERE currency_code='IRT';
  IF v_income_total<>'500' OR v_expense_total<>'0' OR v_net_total<>'500' THEN
    RAISE EXCEPTION 'void transaction remained in period totals';
  END IF; v_checks:=v_checks+1;
  BEGIN PERFORM public.void_transaction(v_expense,'second void');
    RAISE EXCEPTION 'expected ALREADY_VOID rejection';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN IF SQLERRM<>'ALREADY_VOID' THEN RAISE; END IF; v_checks:=v_checks+1; END;
  IF NOT EXISTS(SELECT 1 FROM public.transactions WHERE id=v_expense AND status='void' AND voided_at IS NOT NULL AND void_reason='test correction') THEN
    RAISE EXCEPTION 'void metadata/status was not recorded';
  END IF; v_checks:=v_checks+1;

  PERFORM public.create_transaction('expense',CURRENT_DATE,'300','IRT',v_b,v_expense_category,'spend transfer funds','logic-spend-transfer-credit');
  BEGIN PERFORM public.void_transaction(v_transfer,'reverse transfer');
    RAISE EXCEPTION 'expected transfer void overdraft rejection';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN IF SQLERRM<>'INSUFFICIENT_FUNDS' THEN RAISE; END IF; v_checks:=v_checks+1; END;
  SELECT balance_minor INTO v_balance FROM public.get_account_balances() WHERE account_id=v_b;
  IF v_balance<>'50' OR NOT EXISTS(SELECT 1 FROM public.transactions WHERE id=v_transfer AND status='active') THEN
    RAISE EXCEPTION 'failed transfer void changed history or balance';
  END IF; v_checks:=v_checks+1;

  v_usd := public.create_account('Void guard','cash','IRT','0',NULL);
  v_retry := public.create_transaction('income',CURRENT_DATE,'500','IRT',v_usd,v_income_category,'temporary income','logic-void-guard-income');
  PERFORM public.create_transaction('expense',CURRENT_DATE,'450','IRT',v_usd,v_expense_category,'spend income','logic-void-guard-expense');
  BEGIN PERFORM public.void_transaction(v_retry,'reverse spent income');
    RAISE EXCEPTION 'expected income void overdraft rejection';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN IF SQLERRM<>'INSUFFICIENT_FUNDS' THEN RAISE; END IF; v_checks:=v_checks+1; END;
  SELECT balance_minor INTO v_balance FROM public.get_account_balances() WHERE account_id=v_usd;
  IF v_balance<>'50' OR NOT EXISTS(SELECT 1 FROM public.transactions WHERE id=v_retry AND status='active') THEN
    RAISE EXCEPTION 'failed income void changed history or balance';
  END IF; v_checks:=v_checks+1;
  IF v_checks<>23 THEN RAISE EXCEPTION 'expected 23 logic assertions; ran %',v_checks; END IF;
END;
$$;
RESET ROLE;
SELECT 23 AS checks,23 AS passed,0 AS failed;
ROLLBACK;
