-- Narrow authenticated RPC boundary; all money inputs/outputs cross as decimal text.
CREATE OR REPLACE FUNCTION public._account_balance_minor(p_user_id uuid,p_account_id uuid)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_balance numeric;
BEGIN
  IF auth.uid() IS NULL OR p_user_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'UNAUTHORIZED';
  END IF;
  SELECT a.opening_balance_minor + COALESCE(pg_catalog.sum(
    CASE
      WHEN t.type = 'income' AND t.account_id = a.id THEN t.amount_minor
      WHEN t.type = 'expense' AND t.account_id = a.id THEN -t.amount_minor
      WHEN t.type = 'transfer' AND t.from_account_id = a.id THEN -t.amount_minor
      WHEN t.type = 'transfer' AND t.to_account_id = a.id THEN t.amount_minor
      ELSE 0::numeric
    END
  ),0::numeric)
  INTO v_balance
  FROM public.accounts AS a
  LEFT JOIN public.transactions AS t
    ON t.user_id = a.user_id AND t.status = 'active'
    AND (t.account_id = a.id OR t.from_account_id = a.id OR t.to_account_id = a.id)
  WHERE a.user_id = p_user_id AND a.id = p_account_id
  GROUP BY a.opening_balance_minor;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'ACCOUNT_NOT_FOUND';
  END IF;
  RETURN v_balance;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_account(
  p_name text,p_account_type text,p_currency_code text,
  p_opening_balance_minor text,p_institution text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_opening numeric;
  v_id uuid;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='UNAUTHORIZED'; END IF;
  IF p_name IS NULL OR pg_catalog.length(pg_catalog.btrim(p_name)) NOT BETWEEN 1 AND 120
     OR p_account_type IS NULL OR p_account_type NOT IN ('cash','wallet','bank') THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_ACCOUNT';
  END IF;
  IF p_currency_code IS NULL OR p_currency_code NOT IN ('IRT','USD','EUR','AED','USDT','BTC','ETH') THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='UNKNOWN_CURRENCY';
  END IF;
  IF p_opening_balance_minor IS NULL OR p_opening_balance_minor !~ '^(0|[1-9][0-9]*)$' THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_AMOUNT';
  END IF;
  BEGIN v_opening := p_opening_balance_minor::numeric;
  EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_AMOUNT'; END;
  IF v_opening < 0 OR v_opening >= 1e38::numeric THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_AMOUNT';
  END IF;
  INSERT INTO public.accounts(user_id,name,account_type,institution,opening_balance_minor,currency_code)
  VALUES (v_user_id,pg_catalog.btrim(p_name),p_account_type,p_institution,v_opening,p_currency_code)
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_category(
  p_name text,p_category_type text,p_icon_key text,p_color_token text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_id uuid;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='UNAUTHORIZED'; END IF;
  IF p_name IS NULL OR pg_catalog.length(pg_catalog.btrim(p_name)) NOT BETWEEN 1 AND 80
     OR p_category_type IS NULL OR p_category_type NOT IN ('income','expense')
     OR p_icon_key IS NULL OR p_icon_key NOT IN ('briefcase','sparkles','coins','shopping-bag','home','car','heart','coffee','credit-card')
     OR p_color_token IS NULL OR p_color_token NOT IN ('--chart-1','--chart-2','--chart-3','--chart-4','--chart-5','--chart-6') THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_CATEGORY';
  END IF;
  INSERT INTO public.categories(user_id,name,category_type,icon_key,color_token)
  VALUES (v_user_id,pg_catalog.btrim(p_name),p_category_type,p_icon_key,p_color_token)
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_transaction(
  p_type text,p_transaction_date date,p_amount_minor text,p_currency_code text,
  p_account_id uuid,p_category_id uuid,p_description text,p_idempotency_key text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_amount numeric;
  v_account_currency text;
  v_category_type text;
  v_existing public.transactions%ROWTYPE;
  v_id uuid;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='UNAUTHORIZED'; END IF;
  IF p_type IS NULL OR p_type NOT IN ('income','expense') THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_TRANSACTION_TYPE'; END IF;
  IF p_transaction_date IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_DATE'; END IF;
  IF p_amount_minor IS NULL OR p_amount_minor !~ '^[1-9][0-9]*$' THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_AMOUNT'; END IF;
  BEGIN v_amount := p_amount_minor::numeric;
  EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_AMOUNT'; END;
  IF v_amount <= 0 OR v_amount >= 1e38::numeric OR v_amount <> pg_catalog.trunc(v_amount) THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_AMOUNT';
  END IF;
  IF p_currency_code IS NULL OR p_currency_code NOT IN ('IRT','USD','EUR','AED','USDT','BTC','ETH') THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='UNKNOWN_CURRENCY';
  END IF;
  IF p_idempotency_key IS NULL OR pg_catalog.length(pg_catalog.btrim(p_idempotency_key)) NOT BETWEEN 1 AND 200 THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_IDEMPOTENCY_KEY';
  END IF;
  p_idempotency_key := pg_catalog.btrim(p_idempotency_key);
  IF p_description IS NOT NULL AND pg_catalog.length(p_description) > 1000 THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_DESCRIPTION';
  END IF;
  SELECT a.currency_code INTO v_account_currency
  FROM public.accounts AS a
  WHERE a.user_id = v_user_id AND a.id = p_account_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='ACCOUNT_NOT_FOUND'; END IF;
  IF v_account_currency <> p_currency_code THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='CURRENCY_MISMATCH'; END IF;
  SELECT c.category_type INTO v_category_type
  FROM public.categories AS c
  WHERE c.user_id = v_user_id AND c.id = p_category_id;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='CATEGORY_NOT_FOUND'; END IF;
  IF v_category_type <> p_type THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='CATEGORY_TYPE_MISMATCH'; END IF;

  SELECT t.* INTO v_existing FROM public.transactions AS t
  WHERE t.user_id = v_user_id AND t.idempotency_key = p_idempotency_key;
  IF FOUND THEN
    IF v_existing.type = p_type AND v_existing.transaction_date = p_transaction_date
       AND v_existing.amount_minor = v_amount AND v_existing.currency_code = p_currency_code
       AND v_existing.account_id = p_account_id AND v_existing.category_id = p_category_id
       AND v_existing.description IS NOT DISTINCT FROM p_description THEN
      RETURN v_existing.id;
    END IF;
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='DUPLICATE_TRANSACTION_ID';
  END IF;
  IF p_type = 'expense' AND public._account_balance_minor(v_user_id,p_account_id) < v_amount THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INSUFFICIENT_FUNDS';
  END IF;
  INSERT INTO public.transactions(user_id,type,status,transaction_date,amount_minor,currency_code,
    description,account_id,category_id,idempotency_key)
  VALUES (v_user_id,p_type,'active',p_transaction_date,v_amount,p_currency_code,
    p_description,p_account_id,p_category_id,p_idempotency_key)
  ON CONFLICT (user_id,idempotency_key) DO NOTHING
  RETURNING id INTO v_id;
  IF v_id IS NOT NULL THEN RETURN v_id; END IF;
  SELECT t.* INTO v_existing FROM public.transactions AS t
  WHERE t.user_id = v_user_id AND t.idempotency_key = p_idempotency_key;
  IF v_existing.type = p_type AND v_existing.transaction_date = p_transaction_date
     AND v_existing.amount_minor = v_amount AND v_existing.currency_code = p_currency_code
     AND v_existing.account_id = p_account_id AND v_existing.category_id = p_category_id
     AND v_existing.description IS NOT DISTINCT FROM p_description THEN
    RETURN v_existing.id;
  END IF;
  RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='DUPLICATE_TRANSACTION_ID';
END;
$$;

CREATE OR REPLACE FUNCTION public.create_transfer(
  p_from_account_id uuid,p_to_account_id uuid,p_amount_minor text,p_currency_code text,
  p_transaction_date date,p_idempotency_key text,p_description text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_amount numeric;
  v_from_currency text;
  v_to_currency text;
  v_locked integer;
  v_existing public.transactions%ROWTYPE;
  v_id uuid;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='UNAUTHORIZED'; END IF;
  IF p_from_account_id IS NULL OR p_to_account_id IS NULL OR p_from_account_id = p_to_account_id THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='TRANSFER_SAME_ACCOUNT';
  END IF;
  IF p_transaction_date IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_DATE'; END IF;
  IF p_amount_minor IS NULL OR p_amount_minor !~ '^[1-9][0-9]*$' THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_AMOUNT'; END IF;
  BEGIN v_amount := p_amount_minor::numeric;
  EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_AMOUNT'; END;
  IF v_amount <= 0 OR v_amount >= 1e38::numeric OR v_amount <> pg_catalog.trunc(v_amount) THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_AMOUNT';
  END IF;
  IF p_currency_code IS NULL OR p_currency_code NOT IN ('IRT','USD','EUR','AED','USDT','BTC','ETH') THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='UNKNOWN_CURRENCY';
  END IF;
  IF p_idempotency_key IS NULL OR pg_catalog.length(pg_catalog.btrim(p_idempotency_key)) NOT BETWEEN 1 AND 200 THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_IDEMPOTENCY_KEY';
  END IF;
  p_idempotency_key := pg_catalog.btrim(p_idempotency_key);
  IF p_description IS NOT NULL AND pg_catalog.length(p_description) > 1000 THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_DESCRIPTION';
  END IF;
  PERFORM a.id FROM public.accounts AS a
  WHERE a.user_id = v_user_id AND a.id IN (p_from_account_id,p_to_account_id)
  ORDER BY a.id FOR UPDATE;
  GET DIAGNOSTICS v_locked = ROW_COUNT;
  IF v_locked <> 2 THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='ACCOUNT_NOT_FOUND'; END IF;
  SELECT a.currency_code INTO v_from_currency FROM public.accounts AS a
    WHERE a.user_id=v_user_id AND a.id=p_from_account_id;
  SELECT a.currency_code INTO v_to_currency FROM public.accounts AS a
    WHERE a.user_id=v_user_id AND a.id=p_to_account_id;
  IF v_from_currency <> v_to_currency OR v_from_currency <> p_currency_code THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='CROSS_CURRENCY_TRANSFER_UNSUPPORTED';
  END IF;
  SELECT t.* INTO v_existing FROM public.transactions AS t
  WHERE t.user_id = v_user_id AND t.idempotency_key = p_idempotency_key;
  IF FOUND THEN
    IF v_existing.type='transfer' AND v_existing.transaction_date=p_transaction_date
       AND v_existing.amount_minor=v_amount AND v_existing.currency_code=p_currency_code
       AND v_existing.from_account_id=p_from_account_id AND v_existing.to_account_id=p_to_account_id
       AND v_existing.description IS NOT DISTINCT FROM p_description THEN
      RETURN v_existing.id;
    END IF;
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='DUPLICATE_TRANSACTION_ID';
  END IF;
  IF public._account_balance_minor(v_user_id,p_from_account_id) < v_amount THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INSUFFICIENT_FUNDS';
  END IF;
  INSERT INTO public.transactions(user_id,type,status,transaction_date,amount_minor,currency_code,
    description,from_account_id,to_account_id,idempotency_key)
  VALUES (v_user_id,'transfer','active',p_transaction_date,v_amount,p_currency_code,
    p_description,p_from_account_id,p_to_account_id,p_idempotency_key)
  ON CONFLICT (user_id,idempotency_key) DO NOTHING
  RETURNING id INTO v_id;
  IF v_id IS NOT NULL THEN RETURN v_id; END IF;
  SELECT t.* INTO v_existing FROM public.transactions AS t
  WHERE t.user_id = v_user_id AND t.idempotency_key = p_idempotency_key;
  IF v_existing.type='transfer' AND v_existing.transaction_date=p_transaction_date
     AND v_existing.amount_minor=v_amount AND v_existing.currency_code=p_currency_code
     AND v_existing.from_account_id=p_from_account_id AND v_existing.to_account_id=p_to_account_id
     AND v_existing.description IS NOT DISTINCT FROM p_description THEN
    RETURN v_existing.id;
  END IF;
  RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='DUPLICATE_TRANSACTION_ID';
END;
$$;

CREATE OR REPLACE FUNCTION public.void_transaction(p_transaction_id uuid,p_void_reason text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_before public.transactions%ROWTYPE;
  v_tx public.transactions%ROWTYPE;
  v_locked integer;
  v_debit_account uuid;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='UNAUTHORIZED'; END IF;
  IF p_void_reason IS NULL OR pg_catalog.length(pg_catalog.btrim(p_void_reason)) NOT BETWEEN 1 AND 500 THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_VOID_REASON';
  END IF;
  SELECT t.* INTO v_before FROM public.transactions AS t
  WHERE t.user_id=v_user_id AND t.id=p_transaction_id;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='TRANSACTION_NOT_FOUND'; END IF;
  IF v_before.type='transfer' THEN
    PERFORM a.id FROM public.accounts AS a
    WHERE a.user_id=v_user_id AND a.id IN (v_before.from_account_id,v_before.to_account_id)
    ORDER BY a.id FOR UPDATE;
    GET DIAGNOSTICS v_locked = ROW_COUNT;
    IF v_locked <> 2 THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='ACCOUNT_NOT_FOUND'; END IF;
    v_debit_account := v_before.to_account_id;
  ELSE
    PERFORM a.id FROM public.accounts AS a
    WHERE a.user_id=v_user_id AND a.id=v_before.account_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='ACCOUNT_NOT_FOUND'; END IF;
    IF v_before.type='income' THEN v_debit_account := v_before.account_id; END IF;
  END IF;
  SELECT t.* INTO v_tx FROM public.transactions AS t
  WHERE t.user_id=v_user_id AND t.id=p_transaction_id FOR UPDATE;
  IF v_tx.status='void' THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='ALREADY_VOID'; END IF;
  IF v_debit_account IS NOT NULL
     AND public._account_balance_minor(v_user_id,v_debit_account) < v_tx.amount_minor THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INSUFFICIENT_FUNDS';
  END IF;
  UPDATE public.transactions SET status='void',voided_at=pg_catalog.now(),void_reason=pg_catalog.btrim(p_void_reason)
  WHERE user_id=v_user_id AND id=p_transaction_id;
  RETURN p_transaction_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_account_balances()
RETURNS TABLE(account_id uuid,currency_code text,balance_minor text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='UNAUTHORIZED'; END IF;
  RETURN QUERY SELECT a.id,a.currency_code,public._account_balance_minor(v_user_id,a.id)::text
  FROM public.accounts AS a WHERE a.user_id=v_user_id ORDER BY a.created_at,a.id;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_transactions(p_from_date date DEFAULT NULL,p_to_date date DEFAULT NULL)
RETURNS TABLE(
  id uuid,type text,status text,transaction_date date,amount_minor text,currency_code text,
  description text,account_id uuid,category_id uuid,from_account_id uuid,to_account_id uuid,
  voided_at timestamptz,void_reason text,created_at timestamptz,updated_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='UNAUTHORIZED'; END IF;
  IF (p_from_date IS NULL) <> (p_to_date IS NULL) OR (p_from_date IS NOT NULL AND p_from_date>p_to_date) THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_DATE_RANGE';
  END IF;
  RETURN QUERY SELECT t.id,t.type,t.status,t.transaction_date,t.amount_minor::text,t.currency_code,
    t.description,t.account_id,t.category_id,t.from_account_id,t.to_account_id,
    t.voided_at,t.void_reason,t.created_at,t.updated_at
  FROM public.transactions AS t WHERE t.user_id=v_user_id
    AND (p_from_date IS NULL OR t.transaction_date BETWEEN p_from_date AND p_to_date)
  ORDER BY t.transaction_date DESC,t.created_at DESC,t.id;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_period_totals(p_from_date date,p_to_date date)
RETURNS TABLE(currency_code text,income_minor text,expense_minor text,net_minor text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='UNAUTHORIZED'; END IF;
  IF p_from_date IS NULL OR p_to_date IS NULL OR p_from_date>p_to_date THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_DATE_RANGE';
  END IF;
  RETURN QUERY SELECT t.currency_code,
    COALESCE(pg_catalog.sum(t.amount_minor) FILTER (WHERE t.type='income'),0::numeric)::text,
    COALESCE(pg_catalog.sum(t.amount_minor) FILTER (WHERE t.type='expense'),0::numeric)::text,
    (COALESCE(pg_catalog.sum(t.amount_minor) FILTER (WHERE t.type='income'),0::numeric)
     -COALESCE(pg_catalog.sum(t.amount_minor) FILTER (WHERE t.type='expense'),0::numeric))::text
  FROM public.transactions AS t
  WHERE t.user_id=v_user_id AND t.status='active' AND t.type IN ('income','expense')
    AND t.transaction_date BETWEEN p_from_date AND p_to_date
  GROUP BY t.currency_code ORDER BY t.currency_code;
END;
$$;

REVOKE ALL ON FUNCTION public._account_balance_minor(uuid,uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_account(text,text,text,text,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_category(text,text,text,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_transaction(text,date,text,text,uuid,uuid,text,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_transfer(uuid,uuid,text,text,date,text,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.void_transaction(uuid,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_account_balances() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_transactions(date,date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_period_totals(date,date) FROM PUBLIC, anon, authenticated;
