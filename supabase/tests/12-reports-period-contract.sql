BEGIN;
INSERT INTO auth.users(id,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
VALUES ('88888888-8888-4888-8888-888888888888'::uuid,'{}'::jsonb,'{}'::jsonb,pg_catalog.now(),pg_catalog.now());
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"88888888-8888-4888-8888-888888888888","role":"authenticated"}',true);
DO $$
DECLARE
  v_start date := DATE '2026-01-31';
  v_end date := DATE '2026-02-01';
  v_account uuid;
  v_destination uuid;
  v_income_category uuid;
  v_expense_category uuid;
  v_income uuid;
  v_period_expense uuid;
  v_void_expense uuid;
  v_transfer uuid;
  v_count integer;
  v_income_minor text;
  v_expense_minor text;
  v_net_minor text;
  v_checks integer := 0;
BEGIN
  v_account := public.create_account('Report contract cash','cash','IRT','10000',NULL);
  v_destination := public.create_account('Report contract wallet','wallet','IRT','0',NULL);
  v_income_category := public.create_category('Report contract income','income','briefcase','--chart-1');
  v_expense_category := public.create_category('Report contract expense','expense','home','--chart-2');

  PERFORM public.create_transaction('income',v_start - 1,'50','IRT',v_account,v_income_category,'outside before','report-before');
  v_income := public.create_transaction('income',v_start,'100','IRT',v_account,v_income_category,'inclusive start','report-start');
  v_period_expense := public.create_transaction('expense',v_end,'200','IRT',v_account,v_expense_category,'inclusive end','report-end');
  v_void_expense := public.create_transaction('expense',v_end,'30','IRT',v_account,v_expense_category,'void row','report-void');
  v_transfer := public.create_transfer(v_account,v_destination,'100','IRT',v_end,'report-transfer','transfer excluded');
  PERFORM public.void_transaction(v_void_expense,'contract void');
  PERFORM public.create_transaction('expense',v_end + 1,'40','IRT',v_account,v_expense_category,'outside after','report-after');

  SELECT income_minor,expense_minor,net_minor INTO v_income_minor,v_expense_minor,v_net_minor
  FROM public.get_period_totals(v_start,v_end) WHERE currency_code='IRT';
  IF v_income_minor<>'100' OR v_expense_minor<>'200' OR v_net_minor<>'-100' THEN
    RAISE EXCEPTION 'period aggregate is not inclusive or counted transfer/void/out-of-range rows';
  END IF;
  v_checks:=v_checks+1;

  SELECT pg_catalog.count(*) INTO v_count
  FROM public.get_transactions(v_start,v_end)
  WHERE transaction_date BETWEEN v_start AND v_end;
  IF v_count<>4 THEN RAISE EXCEPTION 'inclusive transaction range returned % rows instead of 4',v_count; END IF;
  v_checks:=v_checks+1;

  IF NOT EXISTS(SELECT 1 FROM public.get_transactions(v_start,v_end) WHERE id=v_income AND transaction_date=v_start) THEN
    RAISE EXCEPTION 'start-boundary row was omitted';
  END IF;
  v_checks:=v_checks+1;

  IF NOT EXISTS(SELECT 1 FROM public.get_transactions(v_start,v_end) WHERE id=v_period_expense AND transaction_date=v_end) THEN
    RAISE EXCEPTION 'end-boundary row was omitted';
  END IF;
  v_checks:=v_checks+1;

  IF EXISTS(SELECT 1 FROM public.get_transactions(v_start,v_end) WHERE id IN (v_void_expense,v_transfer) AND status='active' AND type='expense') THEN
    RAISE EXCEPTION 'unexpected active expense shape for transfer/void rows';
  END IF;
  v_checks:=v_checks+1;

  SELECT pg_catalog.count(*) INTO v_count FROM public.get_transactions(v_start,v_end)
  WHERE id IN (v_void_expense,v_transfer);
  IF v_count<>2 THEN RAISE EXCEPTION 'history rows for void/transfer were not returned'; END IF;
  v_checks:=v_checks+1;

  IF v_checks<>6 THEN RAISE EXCEPTION 'expected 6 checks; ran %',v_checks; END IF;
END;
$$;
RESET ROLE;
SELECT 6 AS checks,6 AS passed,0 AS failed;
ROLLBACK;
