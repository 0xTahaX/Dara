CREATE FUNCTION public.get_recent_transactions()
RETURNS TABLE(
  id uuid,type text,status text,transaction_date date,amount_minor text,currency_code text,
  description text,account_id uuid,category_id uuid,from_account_id uuid,to_account_id uuid,
  voided_at timestamptz,void_reason text,created_at timestamptz,updated_at timestamptz,
  replaces_transaction_id uuid,replaced_by_transaction_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE v_user_id uuid:=auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='UNAUTHORIZED';
  END IF;
  RETURN QUERY
  SELECT t.id,t.type,t.status,t.transaction_date,t.amount_minor::text,t.currency_code,
    t.description,t.account_id,t.category_id,t.from_account_id,t.to_account_id,
    t.voided_at,t.void_reason,t.created_at,t.updated_at,t.replaces_transaction_id,r.id
  FROM public.transactions t
  LEFT JOIN public.transactions r
    ON r.user_id=t.user_id AND r.replaces_transaction_id=t.id
  WHERE t.user_id=v_user_id AND t.currency_code='IRT'
  ORDER BY t.transaction_date DESC,t.created_at DESC,t.id
  LIMIT 5;
END;
$$;
REVOKE ALL ON FUNCTION public.get_recent_transactions() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.get_recent_transactions() TO authenticated;
