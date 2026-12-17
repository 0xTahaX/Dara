-- Read owner goal summaries and full contribution history as exact text money.
CREATE OR REPLACE FUNCTION public.get_goals(
  p_today date DEFAULT CURRENT_DATE,
  p_month_start date DEFAULT NULL,
  p_month_end date DEFAULT NULL
)
RETURNS TABLE(
  goal_id uuid,title text,target_amount_minor text,currency_code text,start_date date,due_date date,
  priority text,note text,current_amount_minor text,remaining_amount_minor text,progress_bp integer,
  completed boolean,status text,archived boolean,archived_at timestamptz,archive_reason text,
  saved_this_month_minor text,as_of_date date,contributions jsonb,created_at timestamptz,updated_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $$
DECLARE v_user_id uuid:=auth.uid();
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  IF p_today IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_DATE'; END IF;
  IF (p_month_start IS NULL)<>(p_month_end IS NULL)
     OR (p_month_start IS NOT NULL AND p_month_start>p_month_end) THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_DATE_RANGE';
  END IF;
  RETURN QUERY
  SELECT g.id,g.title,g.target_amount_minor::text,g.currency_code,g.start_date,g.due_date,
    g.priority,g.note,totals.current_minor::text,
    pg_catalog.greatest(g.target_amount_minor-totals.current_minor,0::numeric)::text,
    pg_catalog.least(10000::numeric,pg_catalog.greatest(0::numeric,
      pg_catalog.floor(totals.current_minor*10000::numeric/g.target_amount_minor)))::integer,
    totals.current_minor>=g.target_amount_minor,
    CASE WHEN totals.current_minor>=g.target_amount_minor THEN 'completed' ELSE 'in_progress' END,
    g.archived_at IS NOT NULL,g.archived_at,g.archive_reason,
    CASE WHEN p_month_start IS NULL THEN NULL ELSE month_totals.month_minor::text END,
    p_today,
    COALESCE(history.items,'[]'::jsonb),g.created_at,g.updated_at
  FROM public.goals AS g
  CROSS JOIN LATERAL (
    SELECT COALESCE(pg_catalog.sum(c.amount_minor) FILTER (WHERE c.status='active'),0::numeric) AS current_minor
    FROM public.goal_contributions AS c
    WHERE c.user_id=g.user_id AND c.goal_id=g.id
  ) AS totals
  CROSS JOIN LATERAL (
    SELECT COALESCE(pg_catalog.sum(c.amount_minor),0::numeric) AS month_minor
    FROM public.goal_contributions AS c
    WHERE c.user_id=g.user_id AND c.goal_id=g.id AND c.status='active'
      AND p_month_start IS NOT NULL AND c.contributed_on BETWEEN p_month_start AND p_month_end
  ) AS month_totals
  CROSS JOIN LATERAL (
    SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'contribution_id',c.id,'amount_minor',c.amount_minor::text,
      'currency_code',c.currency_code,'contributed_on',c.contributed_on,
      'note',c.note,'status',c.status,'voided_at',c.voided_at,
      'void_reason',c.void_reason,'created_at',c.created_at
    ) ORDER BY c.contributed_on,c.created_at,c.id) AS items
    FROM public.goal_contributions AS c
    WHERE c.user_id=g.user_id AND c.goal_id=g.id
  ) AS history
  WHERE g.user_id=v_user_id
  ORDER BY g.archived_at NULLS FIRST,g.due_date NULLS LAST,g.created_at DESC,g.id;
END;
$$;

REVOKE ALL ON FUNCTION public.get_goals(date,date,date) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.get_goals(date,date,date) TO authenticated;
