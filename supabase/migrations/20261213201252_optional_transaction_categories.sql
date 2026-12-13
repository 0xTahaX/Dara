-- Income/expense categories are optional; supplied categories remain owner/type checked.
ALTER TABLE public.transactions DROP CONSTRAINT transactions_type_shape;
ALTER TABLE public.transactions ADD CONSTRAINT transactions_type_shape CHECK (
  (type IN ('income','expense') AND account_id IS NOT NULL
    AND from_account_id IS NULL AND to_account_id IS NULL)
  OR
  (type = 'transfer' AND account_id IS NULL AND category_id IS NULL
    AND from_account_id IS NOT NULL AND to_account_id IS NOT NULL
    AND from_account_id <> to_account_id)
);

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
  IF p_category_id IS NOT NULL THEN
    SELECT c.category_type INTO v_category_type
    FROM public.categories AS c
    WHERE c.user_id = v_user_id AND c.id = p_category_id;
    IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='CATEGORY_NOT_FOUND'; END IF;
    IF v_category_type <> p_type THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='CATEGORY_TYPE_MISMATCH'; END IF;
  END IF;

  SELECT t.* INTO v_existing FROM public.transactions AS t
  WHERE t.user_id = v_user_id AND t.idempotency_key = p_idempotency_key;
  IF FOUND THEN
    IF v_existing.type = p_type AND v_existing.transaction_date = p_transaction_date
       AND v_existing.amount_minor = v_amount AND v_existing.currency_code = p_currency_code
       AND v_existing.account_id = p_account_id AND v_existing.category_id IS NOT DISTINCT FROM p_category_id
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
     AND v_existing.account_id = p_account_id AND v_existing.category_id IS NOT DISTINCT FROM p_category_id
     AND v_existing.description IS NOT DISTINCT FROM p_description THEN
    RETURN v_existing.id;
  END IF;
  RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='DUPLICATE_TRANSACTION_ID';
END;
$$;
REVOKE ALL ON FUNCTION public.create_transaction(text,date,text,text,uuid,uuid,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_transaction(text,date,text,text,uuid,uuid,text,text) TO authenticated;
