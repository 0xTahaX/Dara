BEGIN;
INSERT INTO auth.users(id,aud,role,email,raw_app_meta_data,raw_user_meta_data)
VALUES('dddddddd-dddd-4ddd-8ddd-dddddddddddd','authenticated','authenticated',
 'phase11-debt-test@example.invalid','{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb);
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"dddddddd-dddd-4ddd-8ddd-dddddddddddd","role":"authenticated","aud":"authenticated"}',true);
DO $$
DECLARE
  v_account uuid; v_zero uuid; v_debt uuid; v_receivable uuid; v_due_today uuid; v_charge uuid; v_payment uuid; v_tx uuid;
  v_retry record; v_row record; v_error text; v_balance text; v_income text; v_expense text; v_count int;
  v_checks int:=0; v_today date:=CURRENT_DATE;
BEGIN
  v_account:=public.create_account('Debt contract cash','cash','IRT','1000000',NULL);
  v_zero:=public.create_account('Debt zero cash','cash','IRT','0',NULL);
  v_debt:=public.create_debt('i_owe','Test counterparty','10000',v_today-1,NULL,'test note',250);
  v_charge:=public.add_debt_charge(v_debt,'interest','1000',v_today,'manual only');
  SELECT * INTO v_row FROM public.get_debts(v_today) WHERE debt_id=v_debt;
  IF v_row.remaining_amount_minor<>'11000' OR v_row.status<>'overdue' OR v_row.is_archived THEN RAISE EXCEPTION 'initial debt summary wrong'; END IF; v_checks:=v_checks+1;
  SELECT * INTO v_retry FROM public.add_debt_payment(v_debt,'2000',v_account,v_today,'debt-test-payment');
  v_payment:=v_retry.payment_id; v_tx:=v_retry.transaction_id;
  SELECT * INTO v_retry FROM public.add_debt_payment(v_debt,'2000',v_account,v_today,'debt-test-payment');
  IF v_retry.payment_id<>v_payment OR v_retry.transaction_id<>v_tx THEN RAISE EXCEPTION 'idempotent retry changed IDs'; END IF; v_checks:=v_checks+1;
  SELECT balance_minor INTO v_balance FROM public.get_account_balances() WHERE account_id=v_account;
  SELECT expense_minor INTO v_expense FROM public.get_period_totals(v_today,v_today) WHERE currency_code='IRT';
  IF v_balance<>'998000' OR v_expense<>'2000' THEN RAISE EXCEPTION 'debt expense ledger mismatch %, %',v_balance,v_expense; END IF; v_checks:=v_checks+1;
  IF NOT EXISTS(SELECT 1 FROM public.get_transactions(v_today,v_today) WHERE id=v_tx AND type='expense' AND category_id IS NULL AND status='active') THEN RAISE EXCEPTION 'expense transaction shape incorrect'; END IF; v_checks:=v_checks+1;
  v_error:=NULL; BEGIN PERFORM * FROM public.add_debt_payment(v_debt,'9001',v_account,v_today,'debt-too-much'); EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'OVERPAYMENT' THEN RAISE EXCEPTION 'overpay code %',v_error; END IF; v_checks:=v_checks+1;
  v_error:=NULL; BEGIN PERFORM * FROM public.add_debt_payment(v_debt,'1',v_account,v_today,'debt-test-payment'); EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'IDEMPOTENCY_KEY_REUSED' THEN RAISE EXCEPTION 'idempotency payload conflict code %',v_error; END IF; v_checks:=v_checks+1;

  v_error:=NULL; BEGIN PERFORM public.void_transaction(v_tx,'generic bypass'); EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'DEBT_PAYMENT_REQUIRES_DEDICATED_VOID' THEN RAISE EXCEPTION 'generic debt void guard %',v_error; END IF; v_checks:=v_checks+1;
  PERFORM * FROM public.void_debt_payment(v_payment,'paired void');
  IF NOT EXISTS(SELECT 1 FROM public.get_transactions(v_today,v_today) WHERE id=v_tx AND status='void') THEN RAISE EXCEPTION 'void transaction history missing'; END IF;
  SELECT balance_minor INTO v_balance FROM public.get_account_balances() WHERE account_id=v_account;
  IF v_balance<>'1000000' THEN RAISE EXCEPTION 'paired void failed to restore balance'; END IF; v_checks:=v_checks+1;
  v_error:=NULL; BEGIN PERFORM public.update_debt_details(v_debt,'owed_to_me','Changed','10000',v_today-1,NULL,'test note',250); EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'DEBT_LOCKED_AFTER_ACTIVITY' THEN RAISE EXCEPTION 'active charge edit lock %',v_error; END IF; v_checks:=v_checks+1;

  -- Charge void must not erase charge history when active payments would overpay principal.
  v_receivable:=public.create_debt('owed_to_me','Receivable','100','2099-01-01',NULL,NULL,NULL);
  v_charge:=public.add_debt_charge(v_receivable,'fee','20',v_today,NULL);
  SELECT * INTO v_retry FROM public.add_debt_payment(v_receivable,'110',v_account,v_today,'debt-receivable-payment');
  v_error:=NULL; BEGIN PERFORM public.void_debt_charge(v_charge,'would overpay'); EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'CHARGE_VOID_WOULD_OVERPAY' THEN RAISE EXCEPTION 'charge void error %',v_error; END IF; v_checks:=v_checks+1;
  v_error:=NULL; BEGIN PERFORM public.update_debt_details(v_receivable,'i_owe','Changed','100','2099-01-01',NULL,NULL,NULL); EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'DEBT_LOCKED_AFTER_ACTIVITY' THEN RAISE EXCEPTION 'principal/direction lock %',v_error; END IF; v_checks:=v_checks+1;

  -- Owed-to-me creates income without overdraft validation, and generic void protection applies.
  v_debt:=public.create_debt('owed_to_me','Income payer','50',NULL,NULL,NULL,NULL);
  SELECT * INTO v_retry FROM public.add_debt_payment(v_debt,'50',v_zero,v_today,'debt-income-payment');
  IF NOT EXISTS(SELECT 1 FROM public.get_transactions(v_today,v_today) WHERE id=v_retry.transaction_id AND type='income' AND category_id IS NULL) THEN RAISE EXCEPTION 'owed-to-me is not income'; END IF; v_checks:=v_checks+1;
  PERFORM public.create_transaction('expense',v_today,'50','IRT',v_zero,NULL,'spend income','debt-spend-income');
  v_error:=NULL; BEGIN PERFORM * FROM public.void_debt_payment(v_retry.payment_id,'reverse income'); EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'INSUFFICIENT_FUNDS' THEN RAISE EXCEPTION 'income reversal did not protect balance: %',v_error; END IF; v_checks:=v_checks+1;

  v_due_today:=public.create_debt('i_owe','Due today','10',v_today,NULL,NULL,NULL);
  SELECT * INTO v_row FROM public.get_debts(v_today) WHERE debt_id=v_due_today;
  IF v_row.status<>'active' THEN RAISE EXCEPTION 'due date equal to p_today was not active'; END IF; v_checks:=v_checks+1;
  SELECT * INTO v_retry FROM public.add_debt_payment(v_due_today,'10',v_account,v_today,'debt-paid-status');
  SELECT * INTO v_row FROM public.get_debts(v_today) WHERE debt_id=v_due_today;
  IF v_row.status<>'paid' OR v_row.remaining_amount_minor<>'0' THEN RAISE EXCEPTION 'paid debt status/remaining wrong'; END IF; v_checks:=v_checks+1;
  v_error:=NULL; BEGIN PERFORM * FROM public.add_debt_payment(v_due_today,'1',v_account,v_today,'debt-paid-retry'); EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'PLAN_ALREADY_COMPLETED' THEN RAISE EXCEPTION 'payment on paid debt code %',v_error; END IF; v_checks:=v_checks+1;

  v_debt:=public.create_debt('i_owe','Archive target','1000',NULL,0,NULL,NULL);
  PERFORM public.archive_debt(v_debt,'done');
  v_error:=NULL; BEGIN PERFORM public.add_debt_charge(v_debt,'fee','1',v_today,NULL); EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'DEBT_ARCHIVED' THEN RAISE EXCEPTION 'archived charge accepted: %',v_error; END IF; v_checks:=v_checks+1;
  v_error:=NULL; BEGIN PERFORM * FROM public.add_debt_payment(v_debt,'1',v_account,v_today,'debt-archived-pay'); EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'DEBT_ARCHIVED' THEN RAISE EXCEPTION 'archived payment accepted: %',v_error; END IF; v_checks:=v_checks+1;
  SELECT * INTO v_row FROM public.get_debts(v_today) WHERE debt_id=v_debt;
  IF NOT v_row.is_archived OR v_row.remaining_amount_minor<>'1000' OR v_row.status<>'active' THEN RAISE EXCEPTION 'archive/status read mismatch'; END IF; v_checks:=v_checks+1;
  IF v_checks<>19 THEN RAISE EXCEPTION 'expected 19 contract checks but ran %',v_checks; END IF;
END $$;
RESET ROLE;
SELECT 19 AS checks,19 AS passed,0 AS failed;
ROLLBACK;
