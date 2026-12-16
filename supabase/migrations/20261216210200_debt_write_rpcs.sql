-- Private exact arithmetic helper shared by debt mutation/read RPCs.
CREATE OR REPLACE FUNCTION public._debt_remaining_minor(p_user_id uuid,p_debt_id uuid)
RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT d.principal_amount_minor
    +COALESCE((SELECT pg_catalog.sum(c.amount_minor) FROM public.debt_charges c
      WHERE c.user_id=p_user_id AND c.debt_id=p_debt_id AND c.status='active'),0::numeric)
    -COALESCE((SELECT pg_catalog.sum(p.amount_minor) FROM public.debt_payments p
      WHERE p.user_id=p_user_id AND p.debt_id=p_debt_id AND p.status='active'),0::numeric)
  FROM public.debts d WHERE d.user_id=p_user_id AND d.id=p_debt_id
$$;

CREATE OR REPLACE FUNCTION public.create_debt(
  p_direction text,p_counterparty text,p_principal_minor text,p_due_date date DEFAULT NULL,
  p_reminder_days integer DEFAULT NULL,p_note text DEFAULT NULL,p_rate_basis_points integer DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid:=auth.uid(); v_amount numeric; v_id uuid;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  IF p_direction IS NULL OR p_direction NOT IN ('i_owe','owed_to_me') THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_DIRECTION'; END IF;
  IF p_counterparty IS NULL OR pg_catalog.length(pg_catalog.btrim(p_counterparty)) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_COUNTERPARTY'; END IF;
  IF p_principal_minor IS NULL OR p_principal_minor !~ '^[1-9][0-9]*$' THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_AMOUNT'; END IF;
  BEGIN v_amount:=p_principal_minor::numeric; EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_AMOUNT'; END;
  IF v_amount>=1e38::numeric THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_AMOUNT'; END IF;
  IF p_reminder_days IS NOT NULL AND p_reminder_days NOT BETWEEN 0 AND 365 THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_REMINDER_DAYS'; END IF;
  IF p_note IS NOT NULL AND pg_catalog.length(p_note)>2000 THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_NOTE'; END IF;
  IF p_rate_basis_points IS NOT NULL AND p_rate_basis_points NOT BETWEEN 0 AND 1000000 THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_RATE'; END IF;
  INSERT INTO public.debts(user_id,direction,counterparty,principal_amount_minor,due_date,reminder_days,note,rate_basis_points)
  VALUES(v_user,p_direction,pg_catalog.btrim(p_counterparty),v_amount,p_due_date,p_reminder_days,p_note,p_rate_basis_points)
  RETURNING id INTO v_id; RETURN v_id;
END; $$;

CREATE OR REPLACE FUNCTION public.update_debt_details(
  p_debt_id uuid,p_direction text,p_counterparty text,p_principal_minor text,p_due_date date,
  p_reminder_days integer,p_note text,p_rate_basis_points integer
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid:=auth.uid(); v_debt public.debts%ROWTYPE; v_amount numeric;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  IF p_direction IS NULL OR p_direction NOT IN ('i_owe','owed_to_me') THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_DIRECTION'; END IF;
  IF p_counterparty IS NULL OR pg_catalog.length(pg_catalog.btrim(p_counterparty)) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_COUNTERPARTY'; END IF;
  IF p_principal_minor IS NULL OR p_principal_minor !~ '^[1-9][0-9]*$' THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_AMOUNT'; END IF;
  BEGIN v_amount:=p_principal_minor::numeric; EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_AMOUNT'; END;
  IF v_amount>=1e38::numeric THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_AMOUNT'; END IF;
  IF p_reminder_days IS NOT NULL AND p_reminder_days NOT BETWEEN 0 AND 365 THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_REMINDER_DAYS'; END IF;
  IF p_note IS NOT NULL AND pg_catalog.length(p_note)>2000 THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_NOTE'; END IF;
  IF p_rate_basis_points IS NOT NULL AND p_rate_basis_points NOT BETWEEN 0 AND 1000000 THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_RATE'; END IF;
  SELECT d.* INTO v_debt FROM public.debts d WHERE d.user_id=v_user AND d.id=p_debt_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='DEBT_NOT_FOUND'; END IF;
  UPDATE public.debts SET direction=p_direction,counterparty=pg_catalog.btrim(p_counterparty),
    principal_amount_minor=v_amount,due_date=p_due_date,reminder_days=p_reminder_days,note=p_note,
    rate_basis_points=p_rate_basis_points WHERE user_id=v_user AND id=p_debt_id;
  RETURN p_debt_id;
END; $$;

CREATE OR REPLACE FUNCTION public.add_debt_charge(
  p_debt_id uuid,p_charge_type text,p_amount_minor text,p_charged_on date,p_note text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid:=auth.uid(); v_debt public.debts%ROWTYPE; v_amount numeric; v_id uuid;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  IF p_charge_type IS NULL OR p_charge_type NOT IN ('interest','fee','adjustment') THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_CHARGE_TYPE'; END IF;
  IF p_amount_minor IS NULL OR p_amount_minor !~ '^[1-9][0-9]*$' THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_AMOUNT'; END IF;
  BEGIN v_amount:=p_amount_minor::numeric; EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_AMOUNT'; END;
  IF v_amount>=1e38::numeric THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_AMOUNT'; END IF;
  IF p_charged_on IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_DATE'; END IF;
  IF p_note IS NOT NULL AND pg_catalog.length(p_note)>2000 THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_NOTE'; END IF;
  SELECT d.* INTO v_debt FROM public.debts d WHERE d.user_id=v_user AND d.id=p_debt_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='DEBT_NOT_FOUND'; END IF;
  IF v_debt.archived_at IS NOT NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='DEBT_ARCHIVED'; END IF;
  INSERT INTO public.debt_charges(user_id,debt_id,charge_type,amount_minor,charged_on,note)
  VALUES(v_user,p_debt_id,p_charge_type,v_amount,p_charged_on,p_note) RETURNING id INTO v_id;
  RETURN v_id;
END; $$;

CREATE OR REPLACE FUNCTION public.void_debt_charge(p_charge_id uuid,p_void_reason text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid:=auth.uid(); v_debt_id uuid; v_charge public.debt_charges%ROWTYPE;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  IF p_void_reason IS NULL OR pg_catalog.length(pg_catalog.btrim(p_void_reason)) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_VOID_REASON'; END IF;
  SELECT c.debt_id INTO v_debt_id FROM public.debt_charges c WHERE c.user_id=v_user AND c.id=p_charge_id;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='CHARGE_NOT_FOUND'; END IF;
  PERFORM d.id FROM public.debts d WHERE d.user_id=v_user AND d.id=v_debt_id FOR UPDATE;
  SELECT c.* INTO v_charge FROM public.debt_charges c WHERE c.user_id=v_user AND c.id=p_charge_id FOR UPDATE;
  IF v_charge.status='void' THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='ALREADY_VOID'; END IF;
  IF public._debt_remaining_minor(v_user,v_debt_id)-v_charge.amount_minor<0 THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='CHARGE_VOID_WOULD_OVERPAY'; END IF;
  UPDATE public.debt_charges SET status='void',voided_at=pg_catalog.now(),void_reason=pg_catalog.btrim(p_void_reason)
    WHERE user_id=v_user AND id=p_charge_id;
  RETURN p_charge_id;
END; $$;

CREATE OR REPLACE FUNCTION public.add_debt_payment(
  p_debt_id uuid,p_amount_minor text,p_account_id uuid,p_paid_on date,p_idempotency_key text
) RETURNS TABLE(payment_id uuid,transaction_id uuid) LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid:=auth.uid(); v_debt public.debts%ROWTYPE; v_payment public.debt_payments%ROWTYPE;
  v_amount numeric; v_currency text; v_balance numeric; v_remaining numeric; v_tx uuid; v_pay uuid; v_type text;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  IF p_amount_minor IS NULL OR p_amount_minor !~ '^[1-9][0-9]*$' THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_AMOUNT'; END IF;
  BEGIN v_amount:=p_amount_minor::numeric; EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_AMOUNT'; END;
  IF v_amount>=1e38::numeric THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_AMOUNT'; END IF;
  IF p_account_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='MISSING_ACCOUNT'; END IF;
  IF p_paid_on IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_DATE'; END IF;
  IF p_idempotency_key IS NULL OR pg_catalog.length(pg_catalog.btrim(p_idempotency_key)) NOT BETWEEN 1 AND 180 THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_IDEMPOTENCY_KEY'; END IF;
  p_idempotency_key:=pg_catalog.btrim(p_idempotency_key);
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user::text||':debt-payment:'||p_idempotency_key,0));
  SELECT p.* INTO v_payment FROM public.debt_payments p WHERE p.user_id=v_user AND p.idempotency_key=p_idempotency_key;
  IF FOUND THEN
    IF v_payment.debt_id=p_debt_id AND v_payment.amount_minor=v_amount AND v_payment.account_id=p_account_id AND v_payment.paid_on=p_paid_on THEN
      IF v_payment.status='void' THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='ALREADY_VOID'; END IF;
      payment_id:=v_payment.id; transaction_id:=v_payment.transaction_id; RETURN NEXT; RETURN;
    END IF;
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='IDEMPOTENCY_KEY_REUSED';
  END IF;
  SELECT d.* INTO v_debt FROM public.debts d WHERE d.user_id=v_user AND d.id=p_debt_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='DEBT_NOT_FOUND'; END IF;
  IF v_debt.archived_at IS NOT NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='DEBT_ARCHIVED'; END IF;
  v_remaining:=public._debt_remaining_minor(v_user,p_debt_id);
  IF v_remaining<=0 THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='PLAN_ALREADY_COMPLETED'; END IF;
  IF v_amount>v_remaining THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='OVERPAYMENT'; END IF;
  SELECT a.currency_code INTO v_currency FROM public.accounts a WHERE a.user_id=v_user AND a.id=p_account_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='ACCOUNT_NOT_FOUND'; END IF;
  IF v_currency<>v_debt.currency_code OR v_currency<>'IRT' THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='CURRENCY_MISMATCH'; END IF;
  v_type:=CASE WHEN v_debt.direction='i_owe' THEN 'expense' ELSE 'income' END;
  IF v_type='expense' THEN
    v_balance:=public._account_balance_minor(v_user,p_account_id);
    IF v_balance<v_amount THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INSUFFICIENT_FUNDS'; END IF;
  END IF;
  IF EXISTS(SELECT 1 FROM public.transactions t WHERE t.user_id=v_user AND t.idempotency_key='debt:'||p_idempotency_key) THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='IDEMPOTENCY_KEY_REUSED'; END IF;
  INSERT INTO public.transactions(user_id,type,status,transaction_date,amount_minor,currency_code,description,account_id,category_id,idempotency_key)
  VALUES(v_user,v_type,'active',p_paid_on,v_amount,'IRT','پرداخت بدهی: '||v_debt.counterparty,p_account_id,NULL,'debt:'||p_idempotency_key)
  RETURNING id INTO v_tx;
  INSERT INTO public.debt_payments(user_id,debt_id,paid_on,amount_minor,currency_code,account_id,transaction_id,idempotency_key)
  VALUES(v_user,p_debt_id,p_paid_on,v_amount,'IRT',p_account_id,v_tx,p_idempotency_key) RETURNING id INTO v_pay;
  payment_id:=v_pay; transaction_id:=v_tx; RETURN NEXT;
END; $$;

CREATE OR REPLACE FUNCTION public.void_debt_payment(p_payment_id uuid,p_void_reason text)
RETURNS TABLE(payment_id uuid,transaction_id uuid) LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid:=auth.uid(); v_debt_id uuid; v_account_id uuid; v_payment public.debt_payments%ROWTYPE; v_tx public.transactions%ROWTYPE;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  IF p_void_reason IS NULL OR pg_catalog.length(pg_catalog.btrim(p_void_reason)) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_VOID_REASON'; END IF;
  SELECT p.debt_id,p.account_id INTO v_debt_id,v_account_id FROM public.debt_payments p WHERE p.user_id=v_user AND p.id=p_payment_id;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='PAYMENT_NOT_FOUND'; END IF;
  PERFORM d.id FROM public.debts d WHERE d.user_id=v_user AND d.id=v_debt_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='DEBT_NOT_FOUND'; END IF;
  PERFORM a.id FROM public.accounts a WHERE a.user_id=v_user AND a.id=v_account_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='ACCOUNT_NOT_FOUND'; END IF;
  SELECT p.* INTO v_payment FROM public.debt_payments p WHERE p.user_id=v_user AND p.id=p_payment_id FOR UPDATE;
  IF v_payment.status='void' THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='ALREADY_VOID'; END IF;
  SELECT t.* INTO v_tx FROM public.transactions t WHERE t.user_id=v_user AND t.id=v_payment.transaction_id FOR UPDATE;
  IF NOT FOUND OR v_tx.status='void' THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='PAYMENT_TRANSACTION_MISMATCH'; END IF;
  IF v_tx.type='income' AND public._account_balance_minor(v_user,v_account_id)<v_tx.amount_minor THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INSUFFICIENT_FUNDS'; END IF;
  UPDATE public.transactions SET status='void',voided_at=pg_catalog.now(),void_reason=pg_catalog.btrim(p_void_reason)
    WHERE user_id=v_user AND id=v_payment.transaction_id;
  UPDATE public.debt_payments SET status='void',voided_at=pg_catalog.now(),void_reason=pg_catalog.btrim(p_void_reason)
    WHERE user_id=v_user AND id=p_payment_id;
  payment_id:=p_payment_id; transaction_id:=v_payment.transaction_id; RETURN NEXT;
END; $$;

CREATE OR REPLACE FUNCTION public.archive_debt(p_debt_id uuid,p_archive_reason text)
RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid:=auth.uid(); v_debt public.debts%ROWTYPE; v_time timestamptz:=pg_catalog.now();
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  IF p_archive_reason IS NULL OR pg_catalog.length(pg_catalog.btrim(p_archive_reason)) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_ARCHIVE_REASON'; END IF;
  SELECT d.* INTO v_debt FROM public.debts d WHERE d.user_id=v_user AND d.id=p_debt_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='DEBT_NOT_FOUND'; END IF;
  IF v_debt.archived_at IS NOT NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='DEBT_ARCHIVED'; END IF;
  UPDATE public.debts SET archived_at=v_time,archive_reason=pg_catalog.btrim(p_archive_reason) WHERE user_id=v_user AND id=p_debt_id;
  RETURN v_time;
END; $$;

REVOKE ALL ON FUNCTION public._debt_remaining_minor(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.create_debt(text,text,text,date,integer,text,integer) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.update_debt_details(uuid,text,text,text,date,integer,text,integer) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.add_debt_charge(uuid,text,text,date,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.void_debt_charge(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.add_debt_payment(uuid,text,uuid,date,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.void_debt_payment(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.archive_debt(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.create_debt(text,text,text,date,integer,text,integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_debt_details(uuid,text,text,text,date,integer,text,integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.add_debt_charge(uuid,text,text,date,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.void_debt_charge(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.add_debt_payment(uuid,text,uuid,date,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.void_debt_payment(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.archive_debt(uuid,text) TO authenticated;
