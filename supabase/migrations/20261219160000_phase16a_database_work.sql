-- Phase 16-A database contracts: atomic transaction amendment, bounded report
-- aggregates, and caller-only Auth deletion. All public RPCs are owner scoped.

ALTER TABLE public.transactions
  ADD COLUMN replaces_transaction_id uuid NULL;
ALTER TABLE public.transactions
  ADD CONSTRAINT transactions_replaces_owner_fk
    FOREIGN KEY (user_id,replaces_transaction_id)
    REFERENCES public.transactions(user_id,id)
    ON DELETE NO ACTION DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE public.transactions
  ADD CONSTRAINT transactions_one_replacement_per_original_uq
    UNIQUE (user_id,replaces_transaction_id);

CREATE OR REPLACE FUNCTION public.guard_transaction_mutation()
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
  IF ROW(NEW.id,NEW.user_id,NEW.type,NEW.transaction_date,NEW.amount_minor,
         NEW.currency_code,NEW.description,NEW.account_id,NEW.category_id,
         NEW.from_account_id,NEW.to_account_id,NEW.idempotency_key,
         NEW.replaces_transaction_id,NEW.created_at)
     IS DISTINCT FROM
     ROW(OLD.id,OLD.user_id,OLD.type,OLD.transaction_date,OLD.amount_minor,
         OLD.currency_code,OLD.description,OLD.account_id,OLD.category_id,
         OLD.from_account_id,OLD.to_account_id,OLD.idempotency_key,
         OLD.replaces_transaction_id,OLD.created_at) THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='IMMUTABLE_TRANSACTION';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status
     AND NOT (OLD.status='active' AND NEW.status='void') THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_STATUS_TRANSITION';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.amend_transaction(
  p_transaction_id uuid,
  p_type text,
  p_transaction_date date,
  p_amount_minor text,
  p_currency_code text,
  p_account_id uuid,
  p_category_id uuid,
  p_from_account_id uuid,
  p_to_account_id uuid,
  p_description text,
  p_void_reason text,
  p_idempotency_key text
)
RETURNS TABLE(original_transaction_id uuid,replacement_transaction_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_original public.transactions%ROWTYPE;
  v_existing public.transactions%ROWTYPE;
  v_amount numeric;
  v_category_type text;
  v_locked integer;
  v_required integer;
  v_new_id uuid;
  v_key text;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='UNAUTHORIZED'; END IF;
  IF p_transaction_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='TRANSACTION_NOT_FOUND'; END IF;
  IF p_type IS NULL OR p_type NOT IN ('income','expense','transfer') THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_TRANSACTION_TYPE';
  END IF;
  IF p_transaction_date IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_DATE'; END IF;
  IF p_amount_minor IS NULL OR p_amount_minor !~ '^[1-9][0-9]*$' THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_AMOUNT';
  END IF;
  BEGIN v_amount:=p_amount_minor::numeric;
  EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_AMOUNT'; END;
  IF v_amount<=0 OR v_amount>=1e38::numeric OR v_amount<>pg_catalog.trunc(v_amount) THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_AMOUNT';
  END IF;
  IF p_currency_code IS NULL OR p_currency_code NOT IN ('IRT','USD','EUR','AED','USDT','BTC','ETH') THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='UNKNOWN_CURRENCY';
  END IF;
  IF p_idempotency_key IS NULL OR pg_catalog.length(pg_catalog.btrim(p_idempotency_key)) NOT BETWEEN 1 AND 200 THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_IDEMPOTENCY_KEY';
  END IF;
  v_key:=pg_catalog.btrim(p_idempotency_key);
  IF p_description IS NOT NULL AND pg_catalog.length(p_description)>1000 THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_DESCRIPTION';
  END IF;
  IF p_void_reason IS NULL OR pg_catalog.length(pg_catalog.btrim(p_void_reason)) NOT BETWEEN 1 AND 500 THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_VOID_REASON';
  END IF;

  -- Serialize reuse of an idempotency key, then resolve retries before checking
  -- whether the original has already been voided by this successful operation.
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_user_id::text||':amend:'||v_key,0));
  SELECT t.* INTO v_existing FROM public.transactions t
    WHERE t.user_id=v_user_id AND t.idempotency_key=v_key;
  IF FOUND THEN
    IF v_existing.replaces_transaction_id=p_transaction_id
       AND v_existing.type=p_type AND v_existing.transaction_date=p_transaction_date
       AND v_existing.amount_minor=v_amount AND v_existing.currency_code=p_currency_code
       AND v_existing.account_id IS NOT DISTINCT FROM p_account_id
       AND v_existing.category_id IS NOT DISTINCT FROM p_category_id
       AND v_existing.from_account_id IS NOT DISTINCT FROM p_from_account_id
       AND v_existing.to_account_id IS NOT DISTINCT FROM p_to_account_id
       AND v_existing.description IS NOT DISTINCT FROM p_description THEN
      original_transaction_id:=p_transaction_id;
      replacement_transaction_id:=v_existing.id;
      RETURN NEXT; RETURN;
    END IF;
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='DUPLICATE_TRANSACTION_ID';
  END IF;

  SELECT t.* INTO v_original FROM public.transactions t
    WHERE t.user_id=v_user_id AND t.id=p_transaction_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='TRANSACTION_NOT_FOUND'; END IF;
  IF v_original.status='void' THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='ALREADY_VOID'; END IF;
  IF EXISTS (SELECT 1 FROM public.installment_payments ip
      WHERE ip.user_id=v_user_id AND ip.transaction_id=p_transaction_id)
     OR EXISTS (SELECT 1 FROM public.debt_payments dp
      WHERE dp.user_id=v_user_id AND dp.transaction_id=p_transaction_id) THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='LINKED_PAYMENT_REQUIRES_DEDICATED_FLOW';
  END IF;

  IF (p_type IN ('income','expense') AND
      (p_account_id IS NULL OR p_from_account_id IS NOT NULL OR p_to_account_id IS NOT NULL))
     OR (p_type='transfer' AND
      (p_account_id IS NOT NULL OR p_category_id IS NOT NULL OR p_from_account_id IS NULL
       OR p_to_account_id IS NULL OR p_from_account_id=p_to_account_id)) THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_TRANSACTION_SHAPE';
  END IF;
  IF p_type IN ('income','expense') AND p_category_id IS NOT NULL THEN
    SELECT c.category_type INTO v_category_type FROM public.categories c
      WHERE c.user_id=v_user_id AND c.id=p_category_id;
    IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='CATEGORY_NOT_FOUND'; END IF;
    IF v_category_type<>p_type THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='CATEGORY_TYPE_MISMATCH'; END IF;
  END IF;

  -- Lock all old and replacement accounts in stable UUID order. This avoids
  -- deadlocks when concurrent amendments touch overlapping accounts.
  SELECT pg_catalog.count(*) INTO v_required FROM (
    SELECT DISTINCT x.account_id FROM (
      SELECT v_original.account_id AS account_id WHERE v_original.account_id IS NOT NULL
      UNION ALL SELECT v_original.from_account_id WHERE v_original.from_account_id IS NOT NULL
      UNION ALL SELECT v_original.to_account_id WHERE v_original.to_account_id IS NOT NULL
      UNION ALL SELECT p_account_id WHERE p_account_id IS NOT NULL
      UNION ALL SELECT p_from_account_id WHERE p_from_account_id IS NOT NULL
      UNION ALL SELECT p_to_account_id WHERE p_to_account_id IS NOT NULL
    ) x
  ) ids;
  PERFORM a.id FROM public.accounts a
    WHERE a.user_id=v_user_id AND a.id IN (
      v_original.account_id,v_original.from_account_id,v_original.to_account_id,
      p_account_id,p_from_account_id,p_to_account_id)
    ORDER BY a.id FOR UPDATE;
  GET DIAGNOSTICS v_locked=ROW_COUNT;
  IF v_locked<>v_required THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='ACCOUNT_NOT_FOUND'; END IF;

  IF p_type IN ('income','expense') THEN
    PERFORM 1 FROM public.accounts a WHERE a.user_id=v_user_id AND a.id=p_account_id
      AND a.currency_code=p_currency_code;
    IF NOT FOUND THEN
      IF EXISTS (SELECT 1 FROM public.accounts a WHERE a.user_id=v_user_id AND a.id=p_account_id) THEN
        RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='CURRENCY_MISMATCH';
      END IF;
      RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='ACCOUNT_NOT_FOUND';
    END IF;
  ELSE
    IF NOT EXISTS (SELECT 1 FROM public.accounts a WHERE a.user_id=v_user_id
        AND a.id=p_from_account_id AND a.currency_code=p_currency_code)
       OR NOT EXISTS (SELECT 1 FROM public.accounts a WHERE a.user_id=v_user_id
        AND a.id=p_to_account_id AND a.currency_code=p_currency_code) THEN
      RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='CURRENCY_MISMATCH';
    END IF;
  END IF;

  PERFORM public.void_transaction(p_transaction_id,pg_catalog.btrim(p_void_reason));
  IF p_type='expense' AND public._account_balance_minor(v_user_id,p_account_id)<v_amount THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INSUFFICIENT_FUNDS';
  ELSIF p_type='transfer' AND public._account_balance_minor(v_user_id,p_from_account_id)<v_amount THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INSUFFICIENT_FUNDS';
  END IF;
  INSERT INTO public.transactions(user_id,type,status,transaction_date,amount_minor,currency_code,
      description,account_id,category_id,from_account_id,to_account_id,idempotency_key,
      replaces_transaction_id)
    VALUES(v_user_id,p_type,'active',p_transaction_date,v_amount,p_currency_code,
      p_description,p_account_id,p_category_id,p_from_account_id,p_to_account_id,v_key,p_transaction_id)
    RETURNING id INTO v_new_id;
  original_transaction_id:=p_transaction_id;
  replacement_transaction_id:=v_new_id;
  RETURN NEXT;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_report_monthly_totals(p_month_ranges jsonb)
RETURNS TABLE(month_key text,from_date date,to_date date,income_minor text,expense_minor text,net_minor text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid:=auth.uid();
  v_item jsonb;
  v_count integer;
  v_month text;
  v_from date;
  v_to date;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='UNAUTHORIZED'; END IF;
  IF p_month_ranges IS NULL OR pg_catalog.jsonb_typeof(p_month_ranges)<>'array'
     OR pg_catalog.jsonb_array_length(p_month_ranges)<1
     OR pg_catalog.jsonb_array_length(p_month_ranges)>24 THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_MONTH_RANGES';
  END IF;
  FOR v_item IN SELECT value FROM pg_catalog.jsonb_array_elements(p_month_ranges) LOOP
    IF pg_catalog.jsonb_typeof(v_item) IS DISTINCT FROM 'object'
       OR pg_catalog.jsonb_typeof(v_item->'month') IS DISTINCT FROM 'string'
       OR pg_catalog.jsonb_typeof(v_item->'from') IS DISTINCT FROM 'string'
       OR pg_catalog.jsonb_typeof(v_item->'to') IS DISTINCT FROM 'string'
       OR (v_item->>'month') !~ '^[0-9]{4}-(0[1-9]|1[0-2])$'
       OR (v_item->>'from') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
       OR (v_item->>'to') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN
      RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_MONTH_RANGES';
    END IF;
    BEGIN
      v_month:=v_item->>'month'; v_from:=(v_item->>'from')::date; v_to:=(v_item->>'to')::date;
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_MONTH_RANGES';
    END;
    IF v_from>v_to THEN
      RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_MONTH_RANGES';
    END IF;
  END LOOP;
  SELECT pg_catalog.count(*) INTO v_count FROM (
    SELECT r.month FROM pg_catalog.jsonb_to_recordset(p_month_ranges)
      AS r(month text,"from" date,"to" date) GROUP BY r.month HAVING pg_catalog.count(*)>1
  ) duplicates;
  IF v_count>0 THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_MONTH_RANGES'; END IF;
  SELECT pg_catalog.count(*) INTO v_count FROM (
    SELECT r."from",pg_catalog.lag(r."to") OVER (ORDER BY r."from",r."to") AS prior_to
    FROM pg_catalog.jsonb_to_recordset(p_month_ranges) AS r(month text,"from" date,"to" date)
  ) ordered_ranges WHERE ordered_ranges.prior_to>=ordered_ranges."from";
  IF v_count>0 THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_MONTH_RANGES'; END IF;

  RETURN QUERY
  WITH ranges AS (
    SELECT r.month AS month_key,r."from" AS start_date,r."to" AS end_date
    FROM pg_catalog.jsonb_to_recordset(p_month_ranges) AS r(month text,"from" date,"to" date)
  )
  SELECT r.month_key,r.start_date,r.end_date,
    COALESCE(pg_catalog.sum(t.amount_minor) FILTER (WHERE t.type='income'),0::numeric)::text,
    COALESCE(pg_catalog.sum(t.amount_minor) FILTER (WHERE t.type='expense'),0::numeric)::text,
    (COALESCE(pg_catalog.sum(t.amount_minor) FILTER (WHERE t.type='income'),0::numeric)
      -COALESCE(pg_catalog.sum(t.amount_minor) FILTER (WHERE t.type='expense'),0::numeric))::text
  FROM ranges r LEFT JOIN public.transactions t
    ON t.user_id=v_user_id AND t.currency_code='IRT' AND t.status='active'
      AND t.type IN ('income','expense') AND t.transaction_date BETWEEN r.start_date AND r.end_date
  GROUP BY r.month_key,r.start_date,r.end_date ORDER BY r.start_date,r.month_key;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_report_category_totals(p_from_date date,p_to_date date)
RETURNS TABLE(category_id uuid,category_name text,color_token text,expense_minor text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE v_user_id uuid:=auth.uid();
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='UNAUTHORIZED'; END IF;
  IF p_from_date IS NULL OR p_to_date IS NULL OR p_from_date>p_to_date THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_DATE_RANGE';
  END IF;
  RETURN QUERY SELECT t.category_id,c.name,c.color_token,pg_catalog.sum(t.amount_minor)::text
  FROM public.transactions t LEFT JOIN public.categories c
    ON c.user_id=t.user_id AND c.id=t.category_id
  WHERE t.user_id=v_user_id AND t.currency_code='IRT' AND t.type='expense'
    AND t.status='active' AND t.transaction_date BETWEEN p_from_date AND p_to_date
  GROUP BY t.category_id,c.name,c.color_token
  ORDER BY pg_catalog.sum(t.amount_minor) DESC,t.category_id NULLS LAST;
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_my_account()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE v_user_id uuid:=auth.uid(); v_deleted integer;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='UNAUTHORIZED'; END IF;
  DELETE FROM auth.users u WHERE u.id=v_user_id;
  GET DIAGNOSTICS v_deleted=ROW_COUNT;
  IF v_deleted<>1 THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='AUTH_USER_NOT_FOUND'; END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.amend_transaction(uuid,text,date,text,text,uuid,uuid,uuid,uuid,text,text,text)
  FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.amend_transaction(uuid,text,date,text,text,uuid,uuid,uuid,uuid,text,text,text)
  TO authenticated;
REVOKE ALL ON FUNCTION public.get_report_monthly_totals(jsonb)
  FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.get_report_monthly_totals(jsonb) TO authenticated;
REVOKE ALL ON FUNCTION public.get_report_category_totals(date,date)
  FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.get_report_category_totals(date,date) TO authenticated;
REVOKE ALL ON FUNCTION public.delete_my_account() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.delete_my_account() TO authenticated;
