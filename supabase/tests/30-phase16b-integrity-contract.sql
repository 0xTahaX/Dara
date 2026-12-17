-- Phase 16-B verifier contract. Corruptions exist only inside this transaction.
BEGIN;
INSERT INTO auth.users(id,aud,role,email,raw_app_meta_data,raw_user_meta_data)
VALUES ('1616b000-0000-4000-8000-000000000001','authenticated','authenticated',
  'phase16b-integrity@example.invalid','{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb);

DO $$
DECLARE
  v_user uuid := '1616b000-0000-4000-8000-000000000001';
  v_account uuid;
  v_debt uuid;
  v_overpay_debt uuid;
  v_charge_debt uuid;
  v_plan uuid;
  v_installment uuid;
  v_installment_payment uuid;
  v_installment_tx uuid;
  v_debt_tx uuid;
  v_overpay_tx uuid;
  v_charge_tx uuid;
  v_result record;
  v_code_count bigint;
  v_before numeric;
  v_checks integer := 0;
BEGIN
  PERFORM pg_catalog.set_config('request.jwt.claims',
    '{"sub":"1616b000-0000-4000-8000-000000000001","role":"authenticated","aud":"authenticated"}',true);

  v_account := public.create_account('Phase 16B integrity','cash','IRT','1000000',NULL);
  SELECT * INTO v_result FROM public.create_installment_plan(
    'Integrity plan','Integrity merchant',NULL,'1000','0',1,1,CURRENT_DATE,
    NULL,pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'sequence_no',1,'due_date',CURRENT_DATE,'amount_minor','1000')),'phase16b-integrity-plan');
  v_plan := v_result.plan_id;
  v_installment := v_result.installment_ids[1];
  SELECT * INTO v_result FROM public.pay_installment(
    v_installment,'400',v_account,CURRENT_DATE,'phase16b-integrity-installment');
  v_installment_payment := v_result.payment_id;
  v_installment_tx := v_result.transaction_id;

  v_debt := public.create_debt('i_owe','Integrity debt','1000',NULL,NULL,NULL,NULL);
  SELECT transaction_id INTO v_debt_tx FROM public.add_debt_payment(
    v_debt,'200',v_account,CURRENT_DATE,'phase16b-integrity-debt');

  IF EXISTS (SELECT 1 FROM public.verify_ledger_integrity() WHERE violation_count <> 0) THEN
    RAISE EXCEPTION 'valid ledger rows produced an integrity finding';
  END IF;
  v_checks := v_checks + 1;

  -- An active charge contributes to the debt amount available to repay.
  v_charge_debt := public.create_debt('i_owe','Integrity charge probe','100',NULL,NULL,NULL,NULL);
  INSERT INTO public.debt_charges(user_id,debt_id,charge_type,amount_minor,charged_on)
  VALUES (v_user,v_charge_debt,'fee',100,CURRENT_DATE);
  v_charge_tx := public.create_transaction(
    'expense',CURRENT_DATE,'150','IRT',v_account,NULL,'Integrity charge probe','phase16b-integrity-charge-tx');
  INSERT INTO public.debt_payments(
    user_id,debt_id,paid_on,amount_minor,currency_code,account_id,transaction_id,idempotency_key)
  VALUES (v_user,v_charge_debt,CURRENT_DATE,150,'IRT',v_account,v_charge_tx,'phase16b-integrity-charge-payment');
  SELECT violation_count INTO v_code_count FROM public.verify_ledger_integrity()
    WHERE issue_code='DEBT_OVERPAID';
  IF v_code_count IS DISTINCT FROM 0 THEN RAISE EXCEPTION 'active debt charge was not included in remaining amount, count=%',v_code_count; END IF;
  v_checks := v_checks + 1;

  -- Create one otherwise-valid debt pair whose paid sum deliberately exceeds principal.
  v_overpay_debt := public.create_debt('i_owe','Integrity overpay probe','100',NULL,NULL,NULL,NULL);
  v_overpay_tx := public.create_transaction(
    'expense',CURRENT_DATE,'200','IRT',v_account,NULL,'Integrity overpay probe','phase16b-integrity-overpay-tx');
  INSERT INTO public.debt_payments(
    user_id,debt_id,paid_on,amount_minor,currency_code,account_id,transaction_id,idempotency_key)
  VALUES (v_user,v_overpay_debt,CURRENT_DATE,200,'IRT',v_account,v_overpay_tx,'phase16b-integrity-overpay-payment');

  SELECT violation_count INTO v_code_count FROM public.verify_ledger_integrity()
    WHERE issue_code='DEBT_OVERPAID';
  IF v_code_count IS DISTINCT FROM 1 THEN RAISE EXCEPTION 'debt overpayment not detected, count=%',v_code_count; END IF;
  v_checks := v_checks + 1;

  -- Flush deferred RPC constraints before altering a trigger, then disable the
  -- immutable-ledger trigger only inside this rollback-only verifier test.
  SET CONSTRAINTS ALL IMMEDIATE;
  ALTER TABLE public.transactions DISABLE TRIGGER transactions_guard_mutation;
  SELECT t.amount_minor INTO v_before FROM public.transactions AS t WHERE t.id=v_installment_tx;
  UPDATE public.transactions SET amount_minor=v_before+1 WHERE id=v_installment_tx AND user_id=v_user;
  SELECT violation_count INTO v_code_count FROM public.verify_ledger_integrity()
    WHERE issue_code='INSTALLMENT_PAYMENT_TRANSACTION_MISMATCH';
  IF v_code_count IS DISTINCT FROM 1 THEN RAISE EXCEPTION 'installment mismatch not detected, count=%',v_code_count; END IF;
  UPDATE public.transactions SET amount_minor=v_before WHERE id=v_installment_tx AND user_id=v_user;
  v_checks := v_checks + 1;

  SELECT t.amount_minor INTO v_before FROM public.transactions AS t WHERE t.id=v_debt_tx;
  UPDATE public.transactions SET amount_minor=v_before+1 WHERE id=v_debt_tx AND user_id=v_user;
  SELECT violation_count INTO v_code_count FROM public.verify_ledger_integrity()
    WHERE issue_code='DEBT_PAYMENT_TRANSACTION_MISMATCH';
  IF v_code_count IS DISTINCT FROM 1 THEN RAISE EXCEPTION 'debt mismatch not detected, count=%',v_code_count; END IF;
  UPDATE public.transactions SET amount_minor=v_before WHERE id=v_debt_tx AND user_id=v_user;
  v_checks := v_checks + 1;

  SELECT amount_minor INTO v_before FROM public.installments WHERE id=v_installment AND user_id=v_user;
  UPDATE public.installments SET amount_minor=999 WHERE id=v_installment AND user_id=v_user;
  SELECT violation_count INTO v_code_count FROM public.verify_ledger_integrity()
    WHERE issue_code='INSTALLMENT_PLAN_SCHEDULE_SUM_MISMATCH';
  IF v_code_count IS DISTINCT FROM 1 THEN RAISE EXCEPTION 'schedule mismatch not detected, count=%',v_code_count; END IF;
  UPDATE public.installments SET amount_minor=v_before WHERE id=v_installment AND user_id=v_user;
  v_checks := v_checks + 1;

  UPDATE public.installments SET amount_minor=300 WHERE id=v_installment AND user_id=v_user;
  SELECT violation_count INTO v_code_count FROM public.verify_ledger_integrity()
    WHERE issue_code='INSTALLMENT_DUE_OVERPAID';
  IF v_code_count IS DISTINCT FROM 1 THEN RAISE EXCEPTION 'installment overpayment not detected, count=%',v_code_count; END IF;
  UPDATE public.installments SET amount_minor=v_before WHERE id=v_installment AND user_id=v_user;
  v_checks := v_checks + 1;

  UPDATE public.installment_plans SET total_amount_minor=300 WHERE id=v_plan AND user_id=v_user;
  SELECT violation_count INTO v_code_count FROM public.verify_ledger_integrity()
    WHERE issue_code='INSTALLMENT_PLAN_OVERPAID';
  IF v_code_count IS DISTINCT FROM 1 THEN RAISE EXCEPTION 'plan overpayment not detected, count=%',v_code_count; END IF;
  UPDATE public.installment_plans SET total_amount_minor=1000 WHERE id=v_plan AND user_id=v_user;
  v_checks := v_checks + 1;

  PERFORM public.void_installment_payment(v_installment_payment,'Phase 16B verifier fixture');
  UPDATE public.transactions SET status='active',voided_at=NULL,void_reason=NULL
    WHERE id=v_installment_tx AND user_id=v_user;
  SELECT violation_count INTO v_code_count FROM public.verify_ledger_integrity()
    WHERE issue_code='ACTIVE_TRANSACTION_LINKED_TO_VOID_PAYMENT';
  IF v_code_count IS DISTINCT FROM 1 THEN RAISE EXCEPTION 'active transaction linked to void payment not detected, count=%',v_code_count; END IF;
  UPDATE public.transactions SET status='void',voided_at=pg_catalog.now(),
    void_reason='Phase 16B verifier fixture' WHERE id=v_installment_tx AND user_id=v_user;
  ALTER TABLE public.transactions ENABLE TRIGGER transactions_guard_mutation;
  v_checks := v_checks + 1;

  IF v_checks <> 9 THEN RAISE EXCEPTION 'expected nine verifier assertions; got %',v_checks; END IF;
END;
$$;
SELECT 'phase16b_integrity_contract' AS test_name, 9 AS checks, 9 AS passed, 0 AS failed;
ROLLBACK;
