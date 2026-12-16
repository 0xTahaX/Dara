CREATE OR REPLACE FUNCTION public.get_portfolio_trades(p_include_voided boolean DEFAULT false)
RETURNS TABLE(
  trade_id uuid,symbol text,name text,side text,quantity text,
  price_per_unit_minor text,fee_minor text,currency_code text,trade_date date,
  trade_status text,exit_price_per_unit_minor text,voided_at timestamptz,void_reason text,
  journal jsonb,created_at timestamptz,updated_at timestamptz
) LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid:=auth.uid();
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  RETURN QUERY
  SELECT t.id,t.symbol,t.name,t.side,t.quantity::text,t.price_per_unit_minor::text,
    t.fee_minor::text,t.currency_code,t.trade_date,t.trade_status,
    t.exit_price_per_unit_minor::text,t.voided_at,t.void_reason,
    CASE WHEN j.id IS NULL THEN NULL ELSE pg_catalog.jsonb_build_object(
      'journal_id',j.id,'entry_date',j.entry_date,'strategy',j.strategy,
      'mental_state',j.mental_state,'thesis',j.thesis,'notes',j.notes,
      'created_at',j.created_at,'updated_at',j.updated_at
    ) END,
    t.created_at,t.updated_at
  FROM public.portfolio_trades t
  LEFT JOIN public.trading_journal_entries j
    ON j.user_id=t.user_id AND j.trade_id=t.id
  WHERE t.user_id=v_user AND (COALESCE(p_include_voided,false) OR t.voided_at IS NULL)
  ORDER BY t.trade_date DESC,t.created_at DESC,t.id DESC;
END; $$;

REVOKE ALL ON FUNCTION public.get_portfolio_trades(boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.get_portfolio_trades(boolean) TO authenticated;
