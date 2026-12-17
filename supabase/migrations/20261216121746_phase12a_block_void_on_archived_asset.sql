CREATE OR REPLACE FUNCTION public.void_asset_valuation(p_valuation_id uuid,p_void_reason text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid:=auth.uid(); v_asset_id uuid; v_asset public.assets%ROWTYPE;
  v_val public.asset_valuations%ROWTYPE; v_time timestamptz:=pg_catalog.now();
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  IF p_void_reason IS NULL OR pg_catalog.length(pg_catalog.btrim(p_void_reason)) NOT BETWEEN 1 AND 500 THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_VOID_REASON'; END IF;
  SELECT x.asset_id INTO v_asset_id FROM public.asset_valuations x
    WHERE x.user_id=v_user AND x.id=p_valuation_id;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='VALUATION_NOT_FOUND'; END IF;
  SELECT a.* INTO v_asset FROM public.assets a
    WHERE a.user_id=v_user AND a.id=v_asset_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='ASSET_NOT_FOUND'; END IF;
  IF v_asset.archived_at IS NOT NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='ASSET_ARCHIVED'; END IF;
  SELECT x.* INTO v_val FROM public.asset_valuations x
    WHERE x.user_id=v_user AND x.id=p_valuation_id FOR UPDATE;
  IF v_val.status='void' THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='ALREADY_VOID'; END IF;
  IF (SELECT count(*) FROM public.asset_valuations x
      WHERE x.user_id=v_user AND x.asset_id=v_asset_id AND x.status='active')<=1 THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='LAST_ACTIVE_VALUATION'; END IF;
  UPDATE public.asset_valuations SET status='void',voided_at=v_time,void_reason=pg_catalog.btrim(p_void_reason)
    WHERE user_id=v_user AND id=p_valuation_id;
  RETURN p_valuation_id;
END; $$;
REVOKE ALL ON FUNCTION public.void_asset_valuation(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.void_asset_valuation(uuid,text) TO authenticated;
