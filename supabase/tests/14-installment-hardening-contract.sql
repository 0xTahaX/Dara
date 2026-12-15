-- Phase 9-C contract probe. Every synthetic identity and account is rolled back.
BEGIN;
INSERT INTO auth.users(id,aud,role,email,raw_app_meta_data,raw_user_meta_data)
VALUES ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','authenticated','authenticated',
  'phase9c-hardening@example.invalid','{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb);
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims',
  '{"sub":"cccccccc-cccc-4ccc-8ccc-cccccccccccc","role":"authenticated","aud":"authenticated"}',true);
DO $$
DECLARE
  v_user uuid:='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  v_account uuid; v_category uuid; v_plan uuid; v_installment uuid;
  v_complete_plan uuid; v_complete_installment uuid;
  v_payment uuid; v_transaction uuid; v_complete_payment uuid;
  v_result record; v_error text; v_balance text; v_expense text; v_net text;
  v_tx_count integer; v_active_count integer; v_code text;
BEGIN
  v_account:=public.create_account('Phase 9-C fake cash','cash','IRT','10000000',NULL);
  SELECT id INTO v_category FROM public.categories
    WHERE user_id=v_user AND name='خرید قسطی' AND category_type='expense';
  IF v_category IS NULL THEN RAISE EXCEPTION 'default installment expense category missing'; END IF;

  SELECT * INTO v_result FROM public.create_installment_plan(
    'Phase 9-C installment','Fake store',NULL,'1000','0',1,1,'2027-03-21',NULL,
    '[{"sequence_no":1,"due_date":"2027-03-21","amount_minor":"1000"}]'::jsonb,
    'phase9c-main-plan','2027-03-20');
  v_plan:=v_result.plan_id; v_installment:=v_result.installment_ids[1];

  v_error:=NULL;
  BEGIN
    PERFORM * FROM public.pay_installment(v_installment,'0',v_account,'2027-03-21','phase9c-zero');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'ZERO_AMOUNT' THEN RAISE EXCEPTION 'zero amount result: %',v_error; END IF;

  SELECT * INTO v_result FROM public.pay_installment(
    v_installment,'500',v_account,'2027-03-21','phase9c-partial');
  v_payment:=v_result.payment_id; v_transaction:=v_result.transaction_id;
  IF NOT EXISTS (
    SELECT 1 FROM public.get_transactions('2027-03-21','2027-03-21') t
    WHERE t.id=v_transaction AND t.type='expense' AND t.status='active'
      AND t.amount_minor='500' AND t.category_id=v_category
  ) THEN RAISE EXCEPTION 'payment transaction/category contract failed'; END IF;

  SELECT balance_minor INTO v_balance FROM public.get_account_balances()
    WHERE account_id=v_account AND currency_code='IRT';
  SELECT COALESCE((SELECT expense_minor FROM public.get_period_totals('2027-03-21','2027-03-21')
    WHERE currency_code='IRT'),'0'),
    COALESCE((SELECT net_minor FROM public.get_period_totals('2027-03-21','2027-03-21')
    WHERE currency_code='IRT'),'0') INTO v_expense,v_net;
  SELECT count(*),count(*) FILTER (WHERE status='active') INTO v_tx_count,v_active_count
    FROM public.get_transactions('2027-03-21','2027-03-21');
  IF v_balance<>'9999500' OR v_expense<>'500' OR v_net<>'-500'
     OR v_tx_count<>1 OR v_active_count<>1 THEN
    RAISE EXCEPTION 'after payment aggregates disagree: balance %, expense %, net %, tx %, active %',
      v_balance,v_expense,v_net,v_tx_count,v_active_count;
  END IF;

  v_error:=NULL;
  BEGIN
    PERFORM * FROM public.pay_installment(v_installment,'501',v_account,'2027-03-21','phase9c-overpay');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'OVERPAYMENT' THEN RAISE EXCEPTION 'overpayment result: %',v_error; END IF;

  PERFORM * FROM public.void_installment_payment(v_payment,'phase9c rollback void');
  SELECT balance_minor INTO v_balance FROM public.get_account_balances()
    WHERE account_id=v_account AND currency_code='IRT';
  SELECT COALESCE((SELECT expense_minor FROM public.get_period_totals('2027-03-21','2027-03-21')
    WHERE currency_code='IRT'),'0'),
    COALESCE((SELECT net_minor FROM public.get_period_totals('2027-03-21','2027-03-21')
    WHERE currency_code='IRT'),'0') INTO v_expense,v_net;
  SELECT count(*),count(*) FILTER (WHERE status='active') INTO v_tx_count,v_active_count
    FROM public.get_transactions('2027-03-21','2027-03-21');
  IF v_balance<>'10000000' OR v_expense<>'0' OR v_net<>'0'
     OR v_tx_count<>1 OR v_active_count<>0
     OR NOT EXISTS (SELECT 1 FROM public.get_transactions('2027-03-21','2027-03-21')
       WHERE id=v_transaction AND status='void') THEN
    RAISE EXCEPTION 'after void aggregates/history disagree';
  END IF;

  v_error:=NULL;
  BEGIN
    PERFORM * FROM public.void_installment_payment(v_payment,'second rollback void');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'ALREADY_VOID' THEN RAISE EXCEPTION 'second void result: %',v_error; END IF;

  SELECT * INTO v_result FROM public.create_installment_plan(
    'Phase 9-C completed test','Fake store',NULL,'1000','0',1,1,'2027-03-21',NULL,
    '[{"sequence_no":1,"due_date":"2027-03-21","amount_minor":"1000"}]'::jsonb,
    'phase9c-complete-plan','2027-03-20');
  v_complete_plan:=v_result.plan_id; v_complete_installment:=v_result.installment_ids[1];
  SELECT * INTO v_result FROM public.pay_installment(
    v_complete_installment,'1000',v_account,'2027-03-21','phase9c-complete-pay');
  v_complete_payment:=v_result.payment_id;
  IF NOT EXISTS (SELECT 1 FROM public.get_installment_plans('2027-03-21')
    WHERE plan_id=v_complete_plan AND status='completed') THEN
    RAISE EXCEPTION 'completed plan status missing';
  END IF;

  v_error:=NULL;
  BEGIN
    PERFORM * FROM public.pay_installment(
      v_complete_installment,'1',v_account,'2027-03-21','phase9c-after-complete');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'PLAN_ALREADY_COMPLETED' THEN
    RAISE EXCEPTION 'completed plan payment result: %',v_error;
  END IF;
END;
$$;
SELECT * FROM (VALUES
  ('payment amount zero','P0001','ZERO_AMOUNT'),
  ('payment above remaining balance','P0001','OVERPAYMENT'),
  ('pay completed installment','P0001','PLAN_ALREADY_COMPLETED'),
  ('void already-void payment','P0001','ALREADY_VOID'),
  ('paid transaction category','verified','name=خرید قسطی; type=expense; default_key=installment'),
  ('after payment consistency','verified','balance=9999500; expense=500; net=-500; active_transactions=1'),
  ('after void consistency','verified','balance=10000000; expense=0; net=0; retained_void_transactions=1')
) AS results(scenario,sqlstate_or_result,exact_result);
ROLLBACK;
