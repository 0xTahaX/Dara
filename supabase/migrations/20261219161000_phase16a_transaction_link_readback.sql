-- Expose the additive amendment link through the existing safe read boundary.
-- CREATE OR REPLACE cannot change a table-returning function's OUT row type.
DROP FUNCTION public.get_transactions(date,date);
CREATE FUNCTION public.get_transactions(p_from_date date DEFAULT NULL,p_to_date date DEFAULT NULL)
RETURNS TABLE(
  id uuid,type text,status text,transaction_date date,amount_minor text,currency_code text,
  description text,account_id uuid,category_id uuid,from_account_id uuid,to_account_id uuid,
  voided_at timestamptz,void_reason text,created_at timestamptz,updated_at timestamptz,
  replaces_transaction_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE v_user_id uuid:=auth.uid();
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='UNAUTHORIZED'; END IF;
  IF (p_from_date IS NULL)<>(p_to_date IS NULL)
     OR (p_from_date IS NOT NULL AND p_from_date>p_to_date) THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_DATE_RANGE';
  END IF;
  RETURN QUERY SELECT t.id,t.type,t.status,t.transaction_date,t.amount_minor::text,t.currency_code,
    t.description,t.account_id,t.category_id,t.from_account_id,t.to_account_id,
    t.voided_at,t.void_reason,t.created_at,t.updated_at,t.replaces_transaction_id
  FROM public.transactions t WHERE t.user_id=v_user_id
    AND (p_from_date IS NULL OR t.transaction_date BETWEEN p_from_date AND p_to_date)
  ORDER BY t.transaction_date DESC,t.created_at DESC,t.id;
END;
$$;
REVOKE ALL ON FUNCTION public.get_transactions(date,date) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.get_transactions(date,date) TO authenticated;
GRANT SELECT (replaces_transaction_id) ON public.transactions TO authenticated;
