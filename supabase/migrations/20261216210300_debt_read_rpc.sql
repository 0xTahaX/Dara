CREATE OR REPLACE FUNCTION public.get_debts(p_today date DEFAULT CURRENT_DATE)
RETURNS TABLE(
  debt_id uuid,direction text,counterparty text,principal_amount_minor text,currency_code text,
  due_date date,reminder_days integer,note text,rate_basis_points integer,
  remaining_amount_minor text,status text,is_archived boolean,archived_at timestamptz,archive_reason text,
  charges jsonb,payments jsonb,created_at timestamptz,updated_at timestamptz
) LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid:=auth.uid();
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  IF p_today IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_DATE'; END IF;
  RETURN QUERY
  SELECT d.id,d.direction,d.counterparty,d.principal_amount_minor::text,d.currency_code,d.due_date,
    d.reminder_days,d.note,d.rate_basis_points,rem.remaining::text,
    CASE WHEN rem.remaining=0 THEN 'paid'
      WHEN d.due_date IS NOT NULL AND d.due_date<p_today THEN 'overdue' ELSE 'active' END,
    d.archived_at IS NOT NULL,d.archived_at,d.archive_reason,
    COALESCE((SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'charge_id',c.id,'charge_type',c.charge_type,'amount_minor',c.amount_minor::text,
      'charged_on',c.charged_on,'note',c.note,'status',c.status,'voided_at',c.voided_at,
      'void_reason',c.void_reason) ORDER BY c.charged_on,c.created_at,c.id)
      FROM public.debt_charges c WHERE c.user_id=d.user_id AND c.debt_id=d.id),'[]'::jsonb),
    COALESCE((SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'payment_id',p.id,'paid_on',p.paid_on,'amount_minor',p.amount_minor::text,
      'account_id',p.account_id,'transaction_id',p.transaction_id,'status',p.status,
      'voided_at',p.voided_at,'void_reason',p.void_reason) ORDER BY p.paid_on,p.created_at,p.id)
      FROM public.debt_payments p WHERE p.user_id=d.user_id AND p.debt_id=d.id),'[]'::jsonb),
    d.created_at,d.updated_at
  FROM public.debts d
  CROSS JOIN LATERAL (SELECT public._debt_remaining_minor(d.user_id,d.id) AS remaining) rem
  WHERE d.user_id=v_user ORDER BY d.due_date NULLS LAST,d.created_at DESC,d.id;
END; $$;
REVOKE ALL ON FUNCTION public.get_debts(date) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.get_debts(date) TO authenticated;
