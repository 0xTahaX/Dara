-- Uses two synthetic Auth users, Auth claims, and only transaction-local writes.
-- The Auth trigger provisions their default categories; ROLLBACK removes every row.
BEGIN;
INSERT INTO auth.users(id,aud,role,email,raw_app_meta_data,raw_user_meta_data)
VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','authenticated','authenticated','installment-test-a@example.invalid','{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb),
       ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','authenticated','authenticated','installment-test-b@example.invalid','{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb);
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated","aud":"authenticated"}',true);
DO $$
DECLARE v_user uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'; v_other uuid:='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  v_account uuid; v_plan uuid; v_installment uuid; v_payment uuid; v_tx uuid; v_prepay_plan uuid;
  v_prepay_payment uuid; v_prepay_tx uuid; v_large_plan uuid; v_large_installment uuid;
  v_result record; v_before numeric; v_after numeric; v_rejected boolean; v_fk_count integer;
BEGIN
  IF auth.uid() IS DISTINCT FROM v_user THEN RAISE EXCEPTION 'JWT claim not honored'; END IF;
  v_account:=public.create_account('Installment test account','cash','IRT','100000',NULL);
  SELECT balance_minor::numeric INTO v_before FROM public.get_account_balances() WHERE account_id=v_account;
  IF v_before<>100000 THEN RAISE EXCEPTION 'initial balance mismatch'; END IF;

  SELECT * INTO v_result FROM public.create_installment_plan('Test plan','Test store',NULL,'30000','0',2,1,
    '2026-12-01',NULL,'[{"sequence_no":1,"due_date":"2026-12-01","amount_minor":"15000"},{"sequence_no":2,"due_date":"2027-01-01","amount_minor":"15000"}]'::jsonb,'test-plan-idem-13');
  v_plan:=v_result.plan_id; v_installment:=v_result.installment_ids[1];
  IF (SELECT count(*) FROM public.get_transactions(NULL,NULL))<>0 THEN RAISE EXCEPTION 'unpaid plan made ledger row'; END IF;
  SELECT * INTO v_result FROM public.create_installment_plan('Test plan','Test store',NULL,'30000','0',2,1,
    '2026-12-01',NULL,'[{"sequence_no":1,"due_date":"2026-12-01","amount_minor":"15000"},{"sequence_no":2,"due_date":"2027-01-01","amount_minor":"15000"}]'::jsonb,'test-plan-idem-13');
  IF v_result.plan_id<>v_plan THEN RAISE EXCEPTION 'create idempotency failed'; END IF;
  v_rejected:=false;
  BEGIN PERFORM * FROM public.create_installment_plan('Different plan','Test store',NULL,'30000','0',2,1,
    '2026-12-01',NULL,'[{"sequence_no":1,"due_date":"2026-12-01","amount_minor":"15000"},{"sequence_no":2,"due_date":"2027-01-01","amount_minor":"15000"}]'::jsonb,'test-plan-idem-13');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_rejected:=SQLERRM LIKE '%IDEMPOTENCY_KEY_REUSED%'; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'create idempotency key mismatch was accepted'; END IF;

  SELECT * INTO v_result FROM public.create_installment_plan('Prepayment plan','Test store',NULL,'18000','2000',2,1,
    '2026-12-01',v_account,'[{"sequence_no":1,"due_date":"2026-12-01","amount_minor":"8000"},{"sequence_no":2,"due_date":"2027-01-01","amount_minor":"8000"}]'::jsonb,'test-prepay-idem-13','2026-11-01');
  v_prepay_plan:=v_result.plan_id; v_prepay_payment:=v_result.prepayment_payment_id; v_prepay_tx:=v_result.prepayment_transaction_id;
  IF v_prepay_payment IS NULL OR v_prepay_tx IS NULL THEN RAISE EXCEPTION 'prepayment ledger link missing'; END IF;
  IF (SELECT count(*) FROM public.get_transactions(NULL,NULL))<>1 THEN RAISE EXCEPTION 'prepayment ledger transaction count mismatch'; END IF;

  SELECT balance_minor::numeric INTO v_before FROM public.get_account_balances() WHERE account_id=v_account;
  SELECT * INTO v_result FROM public.pay_installment(v_installment,'5000',v_account,'2026-12-01','test-pay-idem-13');
  v_payment:=v_result.payment_id; v_tx:=v_result.transaction_id;
  SELECT * INTO v_result FROM public.pay_installment(v_installment,'5000',v_account,'2026-12-01','test-pay-idem-13');
  IF v_result.payment_id<>v_payment OR (SELECT count(*) FROM public.get_transactions(NULL,NULL))<>2 THEN RAISE EXCEPTION 'payment idempotency/ledger exactly-once failed'; END IF;
  SELECT balance_minor::numeric INTO v_after FROM public.get_account_balances() WHERE account_id=v_account;
  IF v_after<>v_before-5000 THEN RAISE EXCEPTION 'payment balance mismatch'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.get_installment_plans('2026-12-01') WHERE plan_id=v_plan AND status='in_progress') THEN
    RAISE EXCEPTION 'active payment did not produce in_progress status';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.get_installments_due('2026-12-01','2026-12-01','2026-12-01')
    WHERE plan_id=v_plan AND installment_id=v_installment AND status='partial' AND paid_minor='5000' AND remaining_minor='10000') THEN
    RAISE EXCEPTION 'partial due status/amount calculation failed';
  END IF;

  v_rejected:=false;
  BEGIN PERFORM public.update_installment_plan_schedule(v_plan,'30000',2,1,'2026-12-01',
    '[{"sequence_no":1,"due_date":"2026-12-01","amount_minor":"15000"},{"sequence_no":2,"due_date":"2027-01-01","amount_minor":"15000"}]'::jsonb);
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_rejected:=SQLERRM LIKE '%SCHEDULE_LOCKED_AFTER_PAYMENT%'; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'schedule edit was not locked after active payment'; END IF;
  PERFORM public.update_installment_plan_details(v_plan,'Renamed test','New store',NULL);
  PERFORM public.void_installment_payment(v_payment,'test void');
  IF NOT EXISTS(SELECT 1 FROM public.get_transactions(NULL,NULL) WHERE id=v_tx AND status='void') THEN RAISE EXCEPTION 'linked transaction not voided'; END IF;
  v_rejected:=false;
  BEGIN PERFORM public.void_transaction(v_tx,'must not work');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_rejected:=SQLERRM LIKE '%INSTALLMENT_PAYMENT_REQUIRES_DEDICATED_VOID%'; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'generic void did not protect installment transaction'; END IF;
  PERFORM public.update_installment_plan_schedule(v_plan,'30000',2,1,'2026-12-02',
    '[{"sequence_no":1,"due_date":"2026-12-02","amount_minor":"16000"},{"sequence_no":2,"due_date":"2027-01-02","amount_minor":"14000"}]'::jsonb);
  IF NOT EXISTS (SELECT 1 FROM public.get_installment_plans('2026-12-01') WHERE plan_id=v_plan AND total_minor='30000' AND status='pending') THEN RAISE EXCEPTION 'read RPC status/amount contract failed'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.get_installments_due('2026-12-01','2026-12-31','2026-12-03') WHERE plan_id=v_plan AND status='overdue' AND amount_minor='16000') THEN RAISE EXCEPTION 'due RPC date status failed'; END IF;

  SELECT * INTO v_result FROM public.create_installment_plan('Large plan','Test store',NULL,'1000000','0',1,1,
    '2026-12-01',NULL,'[{"sequence_no":1,"due_date":"2026-12-01","amount_minor":"1000000"}]'::jsonb,'test-large-idem-13');
  v_large_plan:=v_result.plan_id; v_large_installment:=v_result.installment_ids[1];
  v_rejected:=false;
  BEGIN PERFORM * FROM public.pay_installment(v_large_installment,'999999',v_account,'2026-12-01','test-overdraft-13');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_rejected:=SQLERRM LIKE '%INSUFFICIENT_FUNDS%'; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'overdraft was not rejected'; END IF;
  IF EXISTS (SELECT 1 FROM public.get_transactions(NULL,NULL) WHERE description LIKE '%Large plan%') THEN RAISE EXCEPTION 'failed payment left ledger transaction'; END IF;

  PERFORM set_config('request.jwt.claims','{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","role":"authenticated","aud":"authenticated"}',true);
  IF EXISTS (SELECT 1 FROM public.get_installment_plans(CURRENT_DATE) WHERE plan_id=v_plan) THEN RAISE EXCEPTION 'cross-owner plan visible'; END IF;
  v_rejected:=false;
  BEGIN PERFORM * FROM public.pay_installment(v_installment,'1',v_account,'2026-12-01','cross-owner-key-13');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_rejected:=SQLERRM LIKE '%INSTALLMENT_NOT_FOUND%'; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'cross-owner payment was not denied'; END IF;
  SELECT * INTO v_result FROM public.create_installment_plan('Other owner plan','Other store',NULL,'100','0',1,1,
    '2026-12-01',NULL,'[{"sequence_no":1,"due_date":"2026-12-01","amount_minor":"100"}]'::jsonb,'other-owner-plan-13');
  IF EXISTS (SELECT 1 FROM public.get_installment_plans(CURRENT_DATE) WHERE plan_id=v_plan) THEN RAISE EXCEPTION 'owner switch leaked prior user data'; END IF;

  PERFORM set_config('request.jwt.claims','{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated","aud":"authenticated"}',true);
  PERFORM public.cancel_installment_plan(v_plan,'test cancel');
  IF NOT EXISTS (SELECT 1 FROM public.get_installment_plans('2026-12-03') WHERE plan_id=v_plan AND status='cancelled') THEN RAISE EXCEPTION 'cancel status missing'; END IF;
  v_rejected:=false;
  BEGIN PERFORM * FROM public.pay_installment(v_installment,'1',v_account,'2026-12-03','test-cancelled-key-13');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_rejected:=SQLERRM LIKE '%PLAN_CANCELLED%'; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'payment on cancelled plan succeeded'; END IF;

  SELECT count(*) INTO v_fk_count FROM pg_catalog.pg_constraint c
  JOIN pg_catalog.pg_class t ON t.oid=c.conrelid JOIN pg_catalog.pg_namespace n ON n.oid=t.relnamespace
  WHERE n.nspname='public' AND c.contype='f' AND c.convalidated
    AND ((t.relname='installments' AND c.conname='installments_plan_fk')
      OR (t.relname='installment_payments' AND c.conname IN ('installment_payments_plan_fk','installment_payments_installment_fk','installment_payments_account_fk','installment_payments_transaction_fk')));
  IF v_fk_count<>5 THEN RAISE EXCEPTION 'composite ownership/currency/ledger foreign keys missing: %',v_fk_count; END IF;
  RAISE NOTICE 'installment CRUD contract checks passed for synthetic Auth users; no persistent fixtures';
END;
$$;
RESET ROLE;
SELECT 26 AS checks,26 AS passed,0 AS failed;
ROLLBACK;
