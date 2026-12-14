-- Read RPCs return every minor-unit amount as decimal TEXT and derive statuses from p_today.
CREATE OR REPLACE FUNCTION public.get_installment_plans(p_today date DEFAULT CURRENT_DATE)
RETURNS TABLE(
  plan_id uuid,title text,store text,note text,total_minor text,prepayment_minor text,currency_code text,
  installment_count integer,interval_months integer,first_due_date date,paid_minor text,
  remaining_minor text,outstanding_minor text,status text,cancelled_at timestamptz,cancel_reason text,
  installments jsonb,payments jsonb,created_at timestamptz,updated_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $$
DECLARE v_user_id uuid:=auth.uid();
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='UNAUTHORIZED'; END IF;
  IF p_today IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_DATE'; END IF;
  RETURN QUERY
  SELECT p.id,p.title,p.store,p.note,p.total_amount_minor::text,p.prepayment_amount_minor::text,p.currency_code,
    p.installment_count,p.interval_months,p.first_due_date,paid.total_paid::text,
    GREATEST(p.total_amount_minor-paid.total_paid,0::numeric)::text,
    (CASE WHEN p.cancelled_at IS NULL THEN GREATEST(p.total_amount_minor-paid.total_paid,0::numeric)
      ELSE COALESCE((SELECT pg_catalog.sum(GREATEST(i.amount_minor-ia.paid_minor,0::numeric))
        FROM public.installments AS i
        LEFT JOIN LATERAL (SELECT COALESCE(pg_catalog.sum(pay.amount_minor),0::numeric) AS paid_minor
          FROM public.installment_payments AS pay WHERE pay.user_id=i.user_id AND pay.installment_id=i.id AND pay.status='active') AS ia ON true
        WHERE i.user_id=p.user_id AND i.plan_id=p.id AND i.due_date<=p_today),0::numeric) END)::text,
    CASE WHEN p.cancelled_at IS NOT NULL THEN 'cancelled'
      WHEN NOT EXISTS (SELECT 1 FROM public.installments AS i
        LEFT JOIN LATERAL (SELECT COALESCE(pg_catalog.sum(pay.amount_minor),0::numeric) AS paid_minor
          FROM public.installment_payments AS pay WHERE pay.user_id=i.user_id AND pay.installment_id=i.id AND pay.status='active') AS ia ON true
        WHERE i.user_id=p.user_id AND i.plan_id=p.id AND ia.paid_minor<i.amount_minor) THEN 'completed'
      WHEN EXISTS (SELECT 1 FROM public.installments AS i
        LEFT JOIN LATERAL (SELECT COALESCE(pg_catalog.sum(pay.amount_minor),0::numeric) AS paid_minor
          FROM public.installment_payments AS pay WHERE pay.user_id=i.user_id AND pay.installment_id=i.id AND pay.status='active') AS ia ON true
        WHERE i.user_id=p.user_id AND i.plan_id=p.id AND i.due_date<p_today AND ia.paid_minor<i.amount_minor) THEN 'overdue'
      WHEN paid.total_paid>0 THEN 'in_progress' ELSE 'pending' END,
    p.cancelled_at,p.cancel_reason,
    COALESCE((SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'installment_id',i.id,'sequence_no',i.sequence_no,'due_date',i.due_date,
      'amount_minor',i.amount_minor::text,'paid_minor',ia.paid_minor::text,
      'remaining_minor',GREATEST(i.amount_minor-ia.paid_minor,0::numeric)::text,
      'partial',(ia.paid_minor>0 AND ia.paid_minor<i.amount_minor),
      'status',CASE WHEN ia.paid_minor>=i.amount_minor THEN 'paid'
        WHEN i.due_date<p_today THEN 'overdue' WHEN ia.paid_minor>0 THEN 'partial' ELSE 'upcoming' END
    ) ORDER BY i.sequence_no) FROM public.installments AS i
      LEFT JOIN LATERAL (SELECT COALESCE(pg_catalog.sum(pay.amount_minor),0::numeric) AS paid_minor
        FROM public.installment_payments AS pay WHERE pay.user_id=i.user_id AND pay.installment_id=i.id AND pay.status='active') AS ia ON true
      WHERE i.user_id=p.user_id AND i.plan_id=p.id),'[]'::jsonb),
    COALESCE((SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'payment_id',pay.id,'installment_id',pay.installment_id,'kind',pay.kind,'paid_on',pay.paid_on,
      'amount_minor',pay.amount_minor::text,'currency_code',pay.currency_code,'account_id',pay.account_id,
      'transaction_id',pay.transaction_id,'status',pay.status,'voided_at',pay.voided_at,'void_reason',pay.void_reason
    ) ORDER BY pay.paid_on,pay.created_at,pay.id) FROM public.installment_payments AS pay
      WHERE pay.user_id=p.user_id AND pay.plan_id=p.id),'[]'::jsonb),p.created_at,p.updated_at
  FROM public.installment_plans AS p
  LEFT JOIN LATERAL (SELECT COALESCE(pg_catalog.sum(pay.amount_minor),0::numeric) AS total_paid
    FROM public.installment_payments AS pay WHERE pay.user_id=p.user_id AND pay.plan_id=p.id AND pay.status='active') AS paid ON true
  WHERE p.user_id=v_user_id
  ORDER BY p.first_due_date DESC,p.created_at DESC,p.id;
END;
$$;

-- Lists unsettled due rows for a date window; cancelled plans are history-only.
CREATE OR REPLACE FUNCTION public.get_installments_due(
  p_from_date date,p_to_date date,p_today date DEFAULT CURRENT_DATE
)
RETURNS TABLE(
  plan_id uuid,title text,store text,installment_id uuid,sequence_no integer,due_date date,
  amount_minor text,paid_minor text,remaining_minor text,status text,partial boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $$
DECLARE v_user_id uuid:=auth.uid();
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='UNAUTHORIZED'; END IF;
  IF p_from_date IS NULL OR p_to_date IS NULL OR p_today IS NULL OR p_from_date>p_to_date THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_DATE_RANGE';
  END IF;
  RETURN QUERY
  SELECT p.id,p.title,p.store,i.id,i.sequence_no,i.due_date,i.amount_minor::text,ia.paid_minor::text,
    GREATEST(i.amount_minor-ia.paid_minor,0::numeric)::text,
    CASE WHEN i.due_date<p_today THEN 'overdue' WHEN ia.paid_minor>0 THEN 'partial' ELSE 'upcoming' END,
    (ia.paid_minor>0 AND ia.paid_minor<i.amount_minor)
  FROM public.installment_plans AS p
  JOIN public.installments AS i ON i.user_id=p.user_id AND i.plan_id=p.id
  LEFT JOIN LATERAL (SELECT COALESCE(pg_catalog.sum(pay.amount_minor),0::numeric) AS paid_minor
    FROM public.installment_payments AS pay WHERE pay.user_id=i.user_id AND pay.installment_id=i.id AND pay.status='active') AS ia ON true
  WHERE p.user_id=v_user_id AND p.cancelled_at IS NULL
    AND i.due_date BETWEEN p_from_date AND p_to_date AND ia.paid_minor<i.amount_minor
  ORDER BY i.due_date,p.id,i.sequence_no;
END;
$$;

REVOKE ALL ON FUNCTION public.get_installment_plans(date) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.get_installments_due(date,date,date) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.get_installment_plans(date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_installments_due(date,date,date) TO authenticated;
