CREATE OR REPLACE FUNCTION public.get_assets(p_include_archived boolean DEFAULT false)
RETURNS TABLE(
  asset_id uuid,name text,category text,quantity text,unit text,currency_code text,
  cost_basis_amount_minor text,opened_on date,note text,is_archived boolean,
  archived_at timestamptz,archive_reason text,latest_value_amount_minor text,
  latest_valued_on date,latest_valuation_id uuid,valuations jsonb,
  created_at timestamptz,updated_at timestamptz
) LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid:=auth.uid();
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  RETURN QUERY
  SELECT a.id,a.name,a.category,a.quantity::text,a.unit,a.currency_code,
    a.cost_basis_amount_minor::text,a.opened_on,a.note,a.archived_at IS NOT NULL,
    a.archived_at,a.archive_reason,latest.value_amount_minor::text,latest.valued_on,latest.id,
    COALESCE(hist.items,'[]'::jsonb),a.created_at,a.updated_at
  FROM public.assets a
  LEFT JOIN LATERAL (
    SELECT v.id,v.value_amount_minor,v.valued_on
    FROM public.asset_valuations v
    WHERE v.user_id=a.user_id AND v.asset_id=a.id AND v.status='active'
    ORDER BY v.valued_on DESC,v.creation_order DESC LIMIT 1
  ) latest ON true
  LEFT JOIN LATERAL (
    SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'valuation_id',v.id,'value_amount_minor',v.value_amount_minor::text,
      'currency_code',v.currency_code,'valued_on',v.valued_on,'note',v.note,
      'status',v.status,'voided_at',v.voided_at,'void_reason',v.void_reason,
      'creation_order',v.creation_order::text,'created_at',v.created_at
    ) ORDER BY v.valued_on DESC,v.creation_order DESC) AS items
    FROM public.asset_valuations v WHERE v.user_id=a.user_id AND v.asset_id=a.id
  ) hist ON true
  WHERE a.user_id=v_user AND (p_include_archived OR a.archived_at IS NULL)
  ORDER BY a.created_at DESC,a.id DESC;
END; $$;
REVOKE ALL ON FUNCTION public.get_assets(boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.get_assets(boolean) TO authenticated;
