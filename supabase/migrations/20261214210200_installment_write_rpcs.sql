-- Guard against financial history deletion and permit only active-to-void payment changes.
CREATE OR REPLACE FUNCTION public.guard_installment_payment_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF pg_catalog.pg_trigger_depth() > 1 THEN RETURN OLD; END IF;
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='FINANCIAL_DELETE_FORBIDDEN';
  END IF;
  IF OLD.status = 'void' THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='ALREADY_VOID';
  END IF;
  IF ROW(NEW.id,NEW.user_id,NEW.plan_id,NEW.installment_id,NEW.kind,NEW.paid_on,
         NEW.amount_minor,NEW.currency_code,NEW.account_id,NEW.transaction_id,
         NEW.idempotency_key,NEW.created_at)
     IS DISTINCT FROM
     ROW(OLD.id,OLD.user_id,OLD.plan_id,OLD.installment_id,OLD.kind,OLD.paid_on,
         OLD.amount_minor,OLD.currency_code,OLD.account_id,OLD.transaction_id,
         OLD.idempotency_key,OLD.created_at) THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='IMMUTABLE_INSTALLMENT_PAYMENT';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status
     AND NOT (OLD.status='active' AND NEW.status='void') THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_STATUS_TRANSITION';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER installment_payments_guard_mutation
  BEFORE UPDATE OR DELETE ON public.installment_payments
  FOR EACH ROW EXECUTE FUNCTION public.guard_installment_payment_mutation();

CREATE OR REPLACE FUNCTION public.guard_installment_plan_delete()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF pg_catalog.pg_trigger_depth() > 1 THEN RETURN OLD; END IF;
  RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='FINANCIAL_DELETE_FORBIDDEN';
END;
$$;
CREATE TRIGGER installment_plans_no_delete
  BEFORE DELETE ON public.installment_plans
  FOR EACH ROW EXECUTE FUNCTION public.guard_installment_plan_delete();

CREATE OR REPLACE FUNCTION public.assert_installment_payment_transaction()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_payment public.installment_payments%ROWTYPE;
  v_plan public.installment_plans%ROWTYPE;
  v_installment public.installments%ROWTYPE;
  v_transaction public.transactions%ROWTYPE;
  v_default_category uuid;
  v_active_paid numeric;
BEGIN
  IF pg_catalog.to_regclass('public.installment_payments') IS NULL THEN RETURN NULL; END IF;
  SELECT p.* INTO v_payment FROM public.installment_payments AS p
  WHERE p.user_id=NEW.user_id AND p.transaction_id=NEW.transaction_id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT t.* INTO v_transaction FROM public.transactions AS t
  WHERE t.user_id=v_payment.user_id AND t.id=v_payment.transaction_id;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PAYMENT_TRANSACTION_MISMATCH'; END IF;
  SELECT p.* INTO v_plan FROM public.installment_plans AS p
  WHERE p.user_id=v_payment.user_id AND p.id=v_payment.plan_id;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PLAN_NOT_FOUND'; END IF;
  SELECT c.id INTO v_default_category FROM public.categories AS c
  WHERE c.user_id=v_payment.user_id AND c.default_key='installment' AND c.category_type='expense';
  IF v_transaction.type <> 'expense'
     OR v_transaction.amount_minor <> v_payment.amount_minor
     OR v_transaction.currency_code <> v_payment.currency_code
     OR v_transaction.account_id <> v_payment.account_id
     OR v_transaction.transaction_date <> v_payment.paid_on
     OR v_transaction.category_id IS DISTINCT FROM v_default_category
     OR v_transaction.status <> v_payment.status THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PAYMENT_TRANSACTION_MISMATCH';
  END IF;
  IF v_payment.kind='prepayment' THEN
    IF v_payment.installment_id IS NOT NULL
       OR v_payment.amount_minor <> v_plan.prepayment_amount_minor THEN
      RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PAYMENT_PLAN_MISMATCH';
    END IF;
  ELSE
    SELECT i.* INTO v_installment FROM public.installments AS i
    WHERE i.user_id=v_payment.user_id AND i.id=v_payment.installment_id
      AND i.plan_id=v_payment.plan_id;
    IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INSTALLMENT_NOT_FOUND'; END IF;
    SELECT COALESCE(pg_catalog.sum(p.amount_minor),0::numeric) INTO v_active_paid
    FROM public.installment_payments AS p
    WHERE p.user_id=v_payment.user_id AND p.installment_id=v_payment.installment_id
      AND p.status='active';
    IF v_active_paid > v_installment.amount_minor THEN
      RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='OVERPAYMENT';
    END IF;
  END IF;
  RETURN NULL;
END;
$$;
CREATE CONSTRAINT TRIGGER installment_payment_transaction_check
  AFTER INSERT OR UPDATE ON public.installment_payments
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
  EXECUTE FUNCTION public.assert_installment_payment_transaction();

CREATE OR REPLACE FUNCTION public._validate_installment_schedule(
  p_total numeric,p_prepayment numeric,p_count integer,p_first_due_date date,p_schedule jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE v_item jsonb; v_sequence integer; v_due_date date; v_previous_date date;
  v_amount numeric; v_sum numeric:=0; v_index integer:=0; v_date_text text; v_amount_text text;
BEGIN
  IF p_count IS NULL OR p_count < 1 THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_INSTALLMENT_COUNT'; END IF;
  IF p_schedule IS NULL OR pg_catalog.jsonb_typeof(p_schedule)<>'array'
     OR pg_catalog.jsonb_array_length(p_schedule)<>p_count THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_INSTALLMENT_COUNT';
  END IF;
  FOR v_item IN SELECT value FROM pg_catalog.jsonb_array_elements(p_schedule) AS e(value) LOOP
    v_index:=v_index+1;
    IF pg_catalog.jsonb_typeof(v_item)<>'object' OR (v_item->>'sequence_no') !~ '^[1-9][0-9]*$' THEN
      RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_SCHEDULE';
    END IF;
    BEGIN v_sequence:=(v_item->>'sequence_no')::integer;
    EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_SCHEDULE'; END;
    IF v_sequence<>v_index THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_SCHEDULE'; END IF;
    v_date_text:=v_item->>'due_date';
    IF v_date_text IS NULL OR v_date_text !~ '^\d{4}-\d{2}-\d{2}$' THEN
      RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_DATE';
    END IF;
    BEGIN v_due_date:=v_date_text::date;
    EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_DATE'; END;
    IF pg_catalog.to_char(v_due_date,'YYYY-MM-DD')<>v_date_text THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_DATE'; END IF;
    IF (v_index=1 AND v_due_date<>p_first_due_date)
       OR (v_previous_date IS NOT NULL AND v_due_date<=v_previous_date) THEN
      RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_SCHEDULE';
    END IF;
    v_previous_date:=v_due_date;
    v_amount_text:=v_item->>'amount_minor';
    IF v_amount_text IS NULL OR v_amount_text !~ '^[1-9][0-9]*$' THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_AMOUNT'; END IF;
    BEGIN v_amount:=v_amount_text::numeric;
    EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_AMOUNT'; END;
    IF v_amount<=0 OR v_amount>=1e38::numeric OR v_amount<>pg_catalog.trunc(v_amount) THEN
      RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_AMOUNT';
    END IF;
    v_sum:=v_sum+v_amount;
  END LOOP;
  IF v_sum+p_prepayment<>p_total THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_SCHEDULE'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_installment_plan(
  p_title text,p_store text,p_note text,p_total_minor text,p_prepayment_minor text,
  p_installment_count integer,p_interval_months integer,p_first_due_date date,
  p_prepayment_account_id uuid,p_schedule jsonb,p_idempotency_key text,
  p_prepayment_paid_on date DEFAULT CURRENT_DATE
)
RETURNS TABLE(plan_id uuid,prepayment_payment_id uuid,prepayment_transaction_id uuid,installment_ids uuid[])
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid:=auth.uid(); v_total numeric; v_prepayment numeric; v_account_currency text;
  v_balance numeric; v_category_id uuid; v_plan_id uuid; v_existing public.installment_plans%ROWTYPE;
  v_item jsonb; v_seq integer; v_due date; v_amount numeric; v_payment_id uuid; v_transaction_id uuid;
  v_ids uuid[]; v_matches boolean:=true; v_existing_payment public.installment_payments%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='UNAUTHORIZED'; END IF;
  IF p_title IS NULL OR pg_catalog.length(pg_catalog.btrim(p_title)) NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_TITLE'; END IF;
  IF p_store IS NULL OR pg_catalog.length(pg_catalog.btrim(p_store)) NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_STORE'; END IF;
  IF p_note IS NOT NULL AND pg_catalog.length(p_note)>2000 THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_NOTE'; END IF;
  IF p_total_minor IS NULL OR p_total_minor !~ '^[1-9][0-9]*$' THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_TOTAL'; END IF;
  IF p_prepayment_minor IS NULL OR p_prepayment_minor !~ '^(0|[1-9][0-9]*)$' THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_PREPAYMENT'; END IF;
  BEGIN v_total:=p_total_minor::numeric; v_prepayment:=p_prepayment_minor::numeric;
  EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_AMOUNT'; END;
  IF v_total>=1e38::numeric THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_TOTAL'; END IF;
  IF v_prepayment>=v_total OR v_prepayment>=1e38::numeric THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_PREPAYMENT'; END IF;
  IF p_interval_months IS NULL OR p_interval_months<1 THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_INTERVAL'; END IF;
  IF p_first_due_date IS NULL OR p_prepayment_paid_on IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_DATE'; END IF;
  IF p_idempotency_key IS NULL OR pg_catalog.length(pg_catalog.btrim(p_idempotency_key)) NOT BETWEEN 1 AND 180 THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_IDEMPOTENCY_KEY'; END IF;
  p_idempotency_key:=pg_catalog.btrim(p_idempotency_key);
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user_id::text||':plan:'||p_idempotency_key,0));
  PERFORM public._validate_installment_schedule(v_total,v_prepayment,p_installment_count,p_first_due_date,p_schedule);

  SELECT p.* INTO v_existing FROM public.installment_plans AS p
  WHERE p.user_id=v_user_id AND p.idempotency_key=p_idempotency_key;
  IF FOUND THEN
    v_matches:=v_existing.title=pg_catalog.btrim(p_title)
      AND v_existing.store=pg_catalog.btrim(p_store)
      AND v_existing.note IS NOT DISTINCT FROM p_note
      AND v_existing.total_amount_minor=v_total
      AND v_existing.prepayment_amount_minor=v_prepayment
      AND v_existing.installment_count=p_installment_count
      AND v_existing.interval_months=p_interval_months
      AND v_existing.first_due_date=p_first_due_date;
    IF v_matches THEN
      FOR v_item IN SELECT value FROM pg_catalog.jsonb_array_elements(p_schedule) AS e(value) LOOP
        IF NOT EXISTS (SELECT 1 FROM public.installments AS i WHERE i.user_id=v_user_id
          AND i.plan_id=v_existing.id AND i.sequence_no=(v_item->>'sequence_no')::integer
          AND i.due_date=(v_item->>'due_date')::date AND i.amount_minor=(v_item->>'amount_minor')::numeric) THEN
          v_matches:=false; EXIT;
        END IF;
      END LOOP;
    END IF;
    IF v_matches AND v_prepayment>0 THEN
      SELECT p.* INTO v_existing_payment FROM public.installment_payments AS p
      WHERE p.user_id=v_user_id AND p.plan_id=v_existing.id AND p.kind='prepayment';
      v_matches:=FOUND AND v_existing_payment.account_id=p_prepayment_account_id
        AND v_existing_payment.paid_on=p_prepayment_paid_on;
    END IF;
    IF NOT v_matches THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='IDEMPOTENCY_KEY_REUSED'; END IF;
    v_plan_id:=v_existing.id;
    SELECT p.id,p.transaction_id INTO prepayment_payment_id,prepayment_transaction_id
    FROM public.installment_payments AS p WHERE p.user_id=v_user_id AND p.plan_id=v_plan_id AND p.kind='prepayment';
    SELECT COALESCE(pg_catalog.array_agg(i.id ORDER BY i.sequence_no),ARRAY[]::uuid[])
      INTO installment_ids FROM public.installments AS i WHERE i.user_id=v_user_id AND i.plan_id=v_plan_id;
    plan_id:=v_plan_id; RETURN NEXT; RETURN;
  END IF;

  IF p_installment_count<1 THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_INSTALLMENT_COUNT'; END IF;
  IF v_prepayment>0 THEN
    IF p_prepayment_account_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='MISSING_ACCOUNT'; END IF;
    SELECT a.currency_code INTO v_account_currency FROM public.accounts AS a
    WHERE a.user_id=v_user_id AND a.id=p_prepayment_account_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='ACCOUNT_NOT_FOUND'; END IF;
    IF v_account_currency<>'IRT' THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='CURRENCY_MISMATCH'; END IF;
    v_balance:=public._account_balance_minor(v_user_id,p_prepayment_account_id);
    IF v_balance<v_prepayment THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INSUFFICIENT_FUNDS'; END IF;
  END IF;

  INSERT INTO public.installment_plans(user_id,title,store,note,currency_code,total_amount_minor,
    prepayment_amount_minor,installment_count,interval_months,first_due_date,idempotency_key)
  VALUES (v_user_id,pg_catalog.btrim(p_title),pg_catalog.btrim(p_store),p_note,'IRT',v_total,
    v_prepayment,p_installment_count,p_interval_months,p_first_due_date,p_idempotency_key)
  ON CONFLICT (user_id,idempotency_key) DO NOTHING RETURNING id INTO v_plan_id;
  IF v_plan_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='IDEMPOTENCY_KEY_REUSED'; END IF;

  FOR v_item IN SELECT value FROM pg_catalog.jsonb_array_elements(p_schedule) AS e(value) LOOP
    v_seq:=(v_item->>'sequence_no')::integer;
    v_due:=(v_item->>'due_date')::date;
    v_amount:=(v_item->>'amount_minor')::numeric;
    INSERT INTO public.installments(user_id,plan_id,sequence_no,due_date,amount_minor,currency_code)
    VALUES (v_user_id,v_plan_id,v_seq,v_due,v_amount,'IRT') RETURNING id INTO v_transaction_id;
    v_ids:=pg_catalog.array_append(v_ids,v_transaction_id);
  END LOOP;

  IF v_prepayment>0 THEN
    SELECT c.id INTO v_category_id FROM public.categories AS c
    WHERE c.user_id=v_user_id AND c.default_key='installment' AND c.category_type='expense';
    IF EXISTS (SELECT 1 FROM public.transactions AS t WHERE t.user_id=v_user_id
      AND t.idempotency_key='i:p:'||p_idempotency_key) THEN
      RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='IDEMPOTENCY_KEY_REUSED';
    END IF;
    INSERT INTO public.transactions(user_id,type,status,transaction_date,amount_minor,currency_code,
      description,account_id,category_id,idempotency_key)
    VALUES (v_user_id,'expense','active',p_prepayment_paid_on,v_prepayment,'IRT',
      'پیش‌پرداخت '||pg_catalog.btrim(p_title),p_prepayment_account_id,v_category_id,'i:p:'||p_idempotency_key)
    RETURNING id INTO v_transaction_id;
    INSERT INTO public.installment_payments(user_id,plan_id,installment_id,kind,paid_on,amount_minor,
      currency_code,account_id,transaction_id,idempotency_key)
    VALUES (v_user_id,v_plan_id,NULL,'prepayment',p_prepayment_paid_on,v_prepayment,'IRT',
      p_prepayment_account_id,v_transaction_id,'i:p:'||p_idempotency_key)
    RETURNING id INTO v_payment_id;
    prepayment_payment_id:=v_payment_id; prepayment_transaction_id:=v_transaction_id;
  ELSE
    prepayment_payment_id:=NULL; prepayment_transaction_id:=NULL;
  END IF;
  plan_id:=v_plan_id; installment_ids:=v_ids; RETURN NEXT;
END;
$$;

CREATE OR REPLACE FUNCTION public.pay_installment(
  p_installment_id uuid,p_amount_minor text,p_account_id uuid,p_paid_on date,p_idempotency_key text
)
RETURNS TABLE(payment_id uuid,transaction_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid:=auth.uid(); v_plan_id uuid; v_plan public.installment_plans%ROWTYPE;
  v_installment public.installments%ROWTYPE; v_account_currency text; v_balance numeric;
  v_amount numeric; v_paid numeric; v_remaining numeric; v_existing public.installment_payments%ROWTYPE;
  v_category_id uuid; v_transaction_id uuid; v_payment_id uuid; v_tx public.transactions%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='UNAUTHORIZED'; END IF;
  IF p_amount_minor IS NULL OR p_amount_minor !~ '^(0|[1-9][0-9]*)$' THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_AMOUNT'; END IF;
  IF p_amount_minor='0' THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='ZERO_AMOUNT'; END IF;
  BEGIN v_amount:=p_amount_minor::numeric;
  EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_AMOUNT'; END;
  IF v_amount<=0 OR v_amount>=1e38::numeric OR v_amount<>pg_catalog.trunc(v_amount) THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_AMOUNT'; END IF;
  IF p_paid_on IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_DATE'; END IF;
  IF p_account_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='MISSING_ACCOUNT'; END IF;
  IF p_idempotency_key IS NULL OR pg_catalog.length(pg_catalog.btrim(p_idempotency_key)) NOT BETWEEN 1 AND 180 THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_IDEMPOTENCY_KEY'; END IF;
  p_idempotency_key:=pg_catalog.btrim(p_idempotency_key);
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user_id::text||':payment:'||p_idempotency_key,0));
  SELECT p.* INTO v_existing FROM public.installment_payments AS p
  WHERE p.user_id=v_user_id AND p.idempotency_key='i:i:'||p_idempotency_key;
  IF FOUND THEN
    IF v_existing.installment_id=p_installment_id AND v_existing.amount_minor=v_amount
       AND v_existing.account_id=p_account_id AND v_existing.paid_on=p_paid_on THEN
      IF v_existing.status='void' THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='ALREADY_VOID'; END IF;
      payment_id:=v_existing.id; transaction_id:=v_existing.transaction_id; RETURN NEXT; RETURN;
    END IF;
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='IDEMPOTENCY_KEY_REUSED';
  END IF;

  SELECT i.plan_id INTO v_plan_id FROM public.installments AS i
  WHERE i.user_id=v_user_id AND i.id=p_installment_id;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INSTALLMENT_NOT_FOUND'; END IF;
  SELECT p.* INTO v_plan FROM public.installment_plans AS p
  WHERE p.user_id=v_user_id AND p.id=v_plan_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PLAN_NOT_FOUND'; END IF;
  IF v_plan.cancelled_at IS NOT NULL THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PLAN_CANCELLED'; END IF;
  SELECT i.* INTO v_installment FROM public.installments AS i
  WHERE i.user_id=v_user_id AND i.id=p_installment_id AND i.plan_id=v_plan_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INSTALLMENT_NOT_FOUND'; END IF;
  SELECT COALESCE(pg_catalog.sum(p.amount_minor),0::numeric) INTO v_paid
  FROM public.installment_payments AS p
  WHERE p.user_id=v_user_id AND p.installment_id=p_installment_id AND p.status='active';
  v_remaining:=v_installment.amount_minor-v_paid;
  IF v_remaining<=0 THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PLAN_ALREADY_COMPLETED'; END IF;
  IF v_amount>v_remaining THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='OVERPAYMENT'; END IF;
  SELECT a.currency_code INTO v_account_currency FROM public.accounts AS a
  WHERE a.user_id=v_user_id AND a.id=p_account_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='ACCOUNT_NOT_FOUND'; END IF;
  IF v_account_currency<>v_plan.currency_code OR v_account_currency<>'IRT' THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='CURRENCY_MISMATCH'; END IF;
  v_balance:=public._account_balance_minor(v_user_id,p_account_id);
  IF v_balance<v_amount THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INSUFFICIENT_FUNDS'; END IF;
  SELECT c.id INTO v_category_id FROM public.categories AS c
  WHERE c.user_id=v_user_id AND c.default_key='installment' AND c.category_type='expense';
  IF EXISTS (SELECT 1 FROM public.transactions AS t WHERE t.user_id=v_user_id AND t.idempotency_key='i:i:'||p_idempotency_key) THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='IDEMPOTENCY_KEY_REUSED';
  END IF;
  INSERT INTO public.transactions(user_id,type,status,transaction_date,amount_minor,currency_code,
    description,account_id,category_id,idempotency_key)
  VALUES (v_user_id,'expense','active',p_paid_on,v_amount,'IRT',
    'پرداخت قسط '||v_plan.title,p_account_id,v_category_id,'i:i:'||p_idempotency_key)
  RETURNING id INTO v_transaction_id;
  INSERT INTO public.installment_payments(user_id,plan_id,installment_id,kind,paid_on,amount_minor,
    currency_code,account_id,transaction_id,idempotency_key)
  VALUES (v_user_id,v_plan_id,p_installment_id,'installment',p_paid_on,v_amount,'IRT',
    p_account_id,v_transaction_id,'i:i:'||p_idempotency_key)
  RETURNING id INTO v_payment_id;
  payment_id:=v_payment_id; transaction_id:=v_transaction_id; RETURN NEXT;
END;
$$;

CREATE OR REPLACE FUNCTION public.void_installment_payment(p_payment_id uuid,p_void_reason text)
RETURNS TABLE(payment_id uuid,transaction_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid:=auth.uid(); v_plan_id uuid; v_installment_id uuid; v_account_id uuid;
  v_payment public.installment_payments%ROWTYPE; v_tx public.transactions%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='UNAUTHORIZED'; END IF;
  IF p_void_reason IS NULL OR pg_catalog.length(pg_catalog.btrim(p_void_reason)) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_VOID_REASON'; END IF;
  SELECT p.plan_id,p.installment_id,p.account_id INTO v_plan_id,v_installment_id,v_account_id
  FROM public.installment_payments AS p WHERE p.user_id=v_user_id AND p.id=p_payment_id;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PAYMENT_NOT_FOUND'; END IF;
  PERFORM p.id FROM public.installment_plans AS p WHERE p.user_id=v_user_id AND p.id=v_plan_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PLAN_NOT_FOUND'; END IF;
  IF v_installment_id IS NOT NULL THEN
    PERFORM i.id FROM public.installments AS i WHERE i.user_id=v_user_id AND i.id=v_installment_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INSTALLMENT_NOT_FOUND'; END IF;
  END IF;
  PERFORM a.id FROM public.accounts AS a WHERE a.user_id=v_user_id AND a.id=v_account_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='ACCOUNT_NOT_FOUND'; END IF;
  SELECT p.* INTO v_payment FROM public.installment_payments AS p
  WHERE p.user_id=v_user_id AND p.id=p_payment_id FOR UPDATE;
  IF v_payment.status='void' THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='ALREADY_VOID'; END IF;
  SELECT t.* INTO v_tx FROM public.transactions AS t
  WHERE t.user_id=v_user_id AND t.id=v_payment.transaction_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PAYMENT_TRANSACTION_MISMATCH'; END IF;
  IF v_tx.status='void' THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PAYMENT_TRANSACTION_MISMATCH'; END IF;
  UPDATE public.transactions SET status='void',voided_at=pg_catalog.now(),void_reason=pg_catalog.btrim(p_void_reason)
    WHERE user_id=v_user_id AND id=v_payment.transaction_id;
  UPDATE public.installment_payments SET status='void',voided_at=pg_catalog.now(),void_reason=pg_catalog.btrim(p_void_reason)
    WHERE user_id=v_user_id AND id=p_payment_id;
  payment_id:=p_payment_id; transaction_id:=v_payment.transaction_id; RETURN NEXT;
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_installment_plan(p_plan_id uuid,p_cancel_reason text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE v_user_id uuid:=auth.uid(); v_plan public.installment_plans%ROWTYPE; v_unpaid integer;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='UNAUTHORIZED'; END IF;
  IF p_cancel_reason IS NULL OR pg_catalog.length(pg_catalog.btrim(p_cancel_reason)) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_CANCEL_REASON'; END IF;
  SELECT p.* INTO v_plan FROM public.installment_plans AS p WHERE p.user_id=v_user_id AND p.id=p_plan_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PLAN_NOT_FOUND'; END IF;
  IF v_plan.cancelled_at IS NOT NULL THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PLAN_CANCELLED'; END IF;
  SELECT pg_catalog.count(*) INTO v_unpaid FROM public.installments AS i
  WHERE i.user_id=v_user_id AND i.plan_id=p_plan_id AND i.amount_minor > (
    SELECT COALESCE(pg_catalog.sum(p.amount_minor),0::numeric)
    FROM public.installment_payments AS p WHERE p.user_id=v_user_id AND p.installment_id=i.id AND p.status='active'
  );
  IF v_unpaid=0 THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PLAN_ALREADY_COMPLETED'; END IF;
  UPDATE public.installment_plans SET cancelled_at=pg_catalog.now(),cancel_reason=pg_catalog.btrim(p_cancel_reason)
  WHERE user_id=v_user_id AND id=p_plan_id;
  RETURN p_plan_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_installment_plan_details(
  p_plan_id uuid,p_title text,p_store text,p_note text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE v_user_id uuid:=auth.uid();
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='UNAUTHORIZED'; END IF;
  IF p_title IS NULL OR pg_catalog.length(pg_catalog.btrim(p_title)) NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_TITLE'; END IF;
  IF p_store IS NULL OR pg_catalog.length(pg_catalog.btrim(p_store)) NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_STORE'; END IF;
  IF p_note IS NOT NULL AND pg_catalog.length(p_note)>2000 THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_NOTE'; END IF;
  PERFORM p.id FROM public.installment_plans AS p WHERE p.user_id=v_user_id AND p.id=p_plan_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PLAN_NOT_FOUND'; END IF;
  UPDATE public.installment_plans SET title=pg_catalog.btrim(p_title),store=pg_catalog.btrim(p_store),note=p_note
  WHERE user_id=v_user_id AND id=p_plan_id;
  RETURN p_plan_id;
END;
$$;

-- A fully voided payment history unlocks schedule fields; payment rows remain intact.
CREATE OR REPLACE FUNCTION public.update_installment_plan_schedule(
  p_plan_id uuid,p_total_minor text,p_installment_count integer,p_interval_months integer,
  p_first_due_date date,p_schedule jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE v_user_id uuid:=auth.uid(); v_plan public.installment_plans%ROWTYPE;
  v_total numeric; v_item jsonb; v_seq integer; v_due date; v_amount numeric;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='UNAUTHORIZED'; END IF;
  SELECT p.* INTO v_plan FROM public.installment_plans AS p WHERE p.user_id=v_user_id AND p.id=p_plan_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PLAN_NOT_FOUND'; END IF;
  IF v_plan.cancelled_at IS NOT NULL THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PLAN_CANCELLED'; END IF;
  IF p_total_minor IS NULL OR p_total_minor !~ '^[1-9][0-9]*$' THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_TOTAL'; END IF;
  BEGIN v_total:=p_total_minor::numeric;
  EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_TOTAL'; END;
  IF v_total>=1e38::numeric OR v_total<=v_plan.prepayment_amount_minor THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_TOTAL'; END IF;
  IF p_interval_months IS NULL OR p_interval_months<1 THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_INTERVAL'; END IF;
  IF p_first_due_date IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_DATE'; END IF;
  IF EXISTS (SELECT 1 FROM public.installment_payments AS p WHERE p.user_id=v_user_id AND p.plan_id=p_plan_id AND p.status='active') THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='SCHEDULE_LOCKED_AFTER_PAYMENT';
  END IF;
  PERFORM public._validate_installment_schedule(v_total,v_plan.prepayment_amount_minor,p_installment_count,p_first_due_date,p_schedule);
  IF EXISTS (SELECT 1 FROM public.installment_payments AS p JOIN public.installments AS i
    ON i.user_id=p.user_id AND i.id=p.installment_id
    WHERE p.user_id=v_user_id AND p.plan_id=p_plan_id AND i.sequence_no>p_installment_count) THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='SCHEDULE_HISTORY_PRESERVATION';
  END IF;
  UPDATE public.installment_plans SET total_amount_minor=v_total,installment_count=p_installment_count,
    interval_months=p_interval_months,first_due_date=p_first_due_date
  WHERE user_id=v_user_id AND id=p_plan_id;
  FOR v_item IN SELECT value FROM pg_catalog.jsonb_array_elements(p_schedule) AS e(value) LOOP
    v_seq:=(v_item->>'sequence_no')::integer; v_due:=(v_item->>'due_date')::date; v_amount:=(v_item->>'amount_minor')::numeric;
    UPDATE public.installments SET due_date=v_due,amount_minor=v_amount
    WHERE user_id=v_user_id AND plan_id=p_plan_id AND sequence_no=v_seq;
    IF NOT FOUND THEN
      INSERT INTO public.installments(user_id,plan_id,sequence_no,due_date,amount_minor,currency_code)
      VALUES (v_user_id,p_plan_id,v_seq,v_due,v_amount,'IRT');
    END IF;
  END LOOP;
  DELETE FROM public.installments AS i WHERE i.user_id=v_user_id AND i.plan_id=p_plan_id
    AND i.sequence_no>p_installment_count;
  RETURN p_plan_id;
END;
$$;

CREATE TRIGGER installment_plans_touch_updated_at BEFORE UPDATE ON public.installment_plans
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER installments_touch_updated_at BEFORE UPDATE ON public.installments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

REVOKE ALL ON FUNCTION public._validate_installment_schedule(numeric,numeric,integer,date,jsonb) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.guard_installment_payment_mutation() FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.guard_installment_plan_delete() FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.assert_installment_payment_transaction() FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.create_installment_plan(text,text,text,text,text,integer,integer,date,uuid,jsonb,text,date) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.pay_installment(uuid,text,uuid,date,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.void_installment_payment(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.cancel_installment_plan(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.update_installment_plan_details(uuid,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.update_installment_plan_schedule(uuid,text,integer,integer,date,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.create_installment_plan(text,text,text,text,text,integer,integer,date,uuid,jsonb,text,date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.pay_installment(uuid,text,uuid,date,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.void_installment_payment(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_installment_plan(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_installment_plan_details(uuid,text,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_installment_plan_schedule(uuid,text,integer,integer,date,jsonb) TO authenticated;
