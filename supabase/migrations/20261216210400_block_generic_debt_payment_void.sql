-- Both linked-payment domains require paired dedicated void RPCs.
CREATE OR REPLACE FUNCTION public.void_transaction(p_transaction_id uuid,p_void_reason text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_user_id uuid:=auth.uid(); v_before public.transactions%ROWTYPE; v_tx public.transactions%ROWTYPE;
  v_locked integer; v_debit_account uuid;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  IF p_void_reason IS NULL OR pg_catalog.length(pg_catalog.btrim(p_void_reason)) NOT BETWEEN 1 AND 500 THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_VOID_REASON'; END IF;
  SELECT t.* INTO v_before FROM public.transactions t WHERE t.user_id=v_user_id AND t.id=p_transaction_id;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='TRANSACTION_NOT_FOUND'; END IF;
  IF EXISTS(SELECT 1 FROM public.debt_payments dp WHERE dp.user_id=v_user_id AND dp.transaction_id=p_transaction_id) THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='DEBT_PAYMENT_REQUIRES_DEDICATED_VOID'; END IF;
  IF EXISTS(SELECT 1 FROM public.installment_payments ip WHERE ip.user_id=v_user_id AND ip.transaction_id=p_transaction_id) THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INSTALLMENT_PAYMENT_REQUIRES_DEDICATED_VOID'; END IF;
  IF v_before.type='transfer' THEN
    PERFORM a.id FROM public.accounts a WHERE a.user_id=v_user_id
      AND a.id IN(v_before.from_account_id,v_before.to_account_id) ORDER BY a.id FOR UPDATE;
    GET DIAGNOSTICS v_locked=ROW_COUNT;
    IF v_locked<>2 THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='ACCOUNT_NOT_FOUND'; END IF;
    v_debit_account:=v_before.to_account_id;
  ELSE
    PERFORM a.id FROM public.accounts a WHERE a.user_id=v_user_id AND a.id=v_before.account_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='ACCOUNT_NOT_FOUND'; END IF;
    IF v_before.type='income' THEN v_debit_account:=v_before.account_id; END IF;
  END IF;
  SELECT t.* INTO v_tx FROM public.transactions t WHERE t.user_id=v_user_id AND t.id=p_transaction_id FOR UPDATE;
  IF v_tx.status='void' THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='ALREADY_VOID'; END IF;
  IF v_debit_account IS NOT NULL AND public._account_balance_minor(v_user_id,v_debit_account)<v_tx.amount_minor THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INSUFFICIENT_FUNDS'; END IF;
  UPDATE public.transactions SET status='void',voided_at=pg_catalog.now(),void_reason=pg_catalog.btrim(p_void_reason)
    WHERE user_id=v_user_id AND id=p_transaction_id;
  RETURN p_transaction_id;
END; $$;
REVOKE ALL ON FUNCTION public.void_transaction(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.void_transaction(uuid,text) TO authenticated;
