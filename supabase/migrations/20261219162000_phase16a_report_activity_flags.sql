-- Cheap report metadata so consumers do not fetch large transaction histories
-- merely to decide whether to show an empty state or the currency notice.
CREATE FUNCTION public.get_report_activity_flags(p_from_date date,p_to_date date)
RETURNS TABLE(has_active_irt_transactions boolean,has_non_irt_transactions boolean)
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
  RETURN QUERY SELECT
    EXISTS(SELECT 1 FROM public.transactions t WHERE t.user_id=v_user_id
      AND t.currency_code='IRT' AND t.status='active'
      AND t.transaction_date BETWEEN p_from_date AND p_to_date),
    EXISTS(SELECT 1 FROM public.transactions t WHERE t.user_id=v_user_id
      AND t.currency_code<>'IRT' AND t.transaction_date BETWEEN p_from_date AND p_to_date);
END;
$$;
REVOKE ALL ON FUNCTION public.get_report_activity_flags(date,date)
  FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.get_report_activity_flags(date,date) TO authenticated;
