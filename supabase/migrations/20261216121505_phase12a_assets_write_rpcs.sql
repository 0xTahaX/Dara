CREATE OR REPLACE FUNCTION public._asset_parse_integer(p_value text,p_allow_zero boolean DEFAULT true)
RETURNS numeric LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
DECLARE v numeric;
BEGIN
  IF p_value IS NULL OR p_value !~ '^(0|[1-9][0-9]*)$'
     OR (NOT p_allow_zero AND p_value='0') THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_AMOUNT';
  END IF;
  BEGIN v:=p_value::numeric; EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_AMOUNT'; END;
  IF v>=1e38::numeric THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_AMOUNT'; END IF;
  RETURN v;
END; $$;

CREATE OR REPLACE FUNCTION public._asset_parse_quantity(p_value text)
RETURNS numeric LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
DECLARE v numeric;
BEGIN
  IF p_value IS NULL THEN RETURN NULL; END IF;
  IF p_value !~ '^(0|[1-9][0-9]*)(\.[0-9]{1,18})?$' THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_QUANTITY'; END IF;
  BEGIN v:=p_value::numeric; EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_QUANTITY'; END;
  IF v>=1e38::numeric THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_QUANTITY'; END IF;
  RETURN v;
END; $$;

CREATE OR REPLACE FUNCTION public.create_asset(
  p_name text,p_category text,p_quantity text,p_unit text,p_cost_basis_minor text,
  p_opened_on date,p_note text,p_initial_value_minor text,p_valued_on date,
  p_idempotency_key text
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid:=auth.uid(); v_asset_id uuid; v_existing public.asset_valuations%ROWTYPE;
  v_qty numeric; v_cost numeric; v_value numeric; v_today date;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  IF p_name IS NULL OR pg_catalog.length(pg_catalog.btrim(p_name)) NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_NAME'; END IF;
  IF p_category IS NULL OR p_category NOT IN ('crypto','investment','gold_fx','other') THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_CATEGORY'; END IF;
  IF p_unit IS NOT NULL AND pg_catalog.length(pg_catalog.btrim(p_unit)) NOT BETWEEN 1 AND 40 THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_UNIT'; END IF;
  IF p_note IS NOT NULL AND pg_catalog.length(p_note)>2000 THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_NOTE'; END IF;
  IF p_idempotency_key IS NULL OR pg_catalog.length(pg_catalog.btrim(p_idempotency_key)) NOT BETWEEN 1 AND 180 THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_IDEMPOTENCY_KEY'; END IF;
  p_idempotency_key:=pg_catalog.btrim(p_idempotency_key);
  v_today:=(pg_catalog.statement_timestamp() AT TIME ZONE 'Asia/Tehran')::date;
  IF p_valued_on IS NULL OR p_valued_on>v_today+1 THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_VALUATION_DATE'; END IF;
  IF p_opened_on IS NOT NULL AND p_opened_on>v_today THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_OPENED_DATE'; END IF;
  v_qty:=public._asset_parse_quantity(p_quantity);
  v_cost:=public._asset_parse_integer(p_cost_basis_minor,true);
  v_value:=public._asset_parse_integer(p_initial_value_minor,true);
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user::text||':asset-create:'||p_idempotency_key,0));
  SELECT v.* INTO v_existing FROM public.asset_valuations v WHERE v.user_id=v_user AND v.idempotency_key=p_idempotency_key;
  IF FOUND THEN
    SELECT a.id INTO v_asset_id FROM public.assets a WHERE a.user_id=v_user AND a.id=v_existing.asset_id
      AND a.name=pg_catalog.btrim(p_name) AND a.category=p_category
      AND a.quantity IS NOT DISTINCT FROM v_qty AND a.unit IS NOT DISTINCT FROM NULLIF(pg_catalog.btrim(p_unit),'')
      AND a.cost_basis_amount_minor=v_cost AND a.opened_on IS NOT DISTINCT FROM p_opened_on
      AND a.note IS NOT DISTINCT FROM p_note
      AND v_existing.value_amount_minor=v_value AND v_existing.valued_on=p_valued_on
      AND v_existing.note IS NOT DISTINCT FROM p_note;
    IF v_asset_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='IDEMPOTENCY_KEY_REUSED'; END IF;
    RETURN v_asset_id;
  END IF;
  INSERT INTO public.assets(user_id,name,category,quantity,unit,cost_basis_amount_minor,opened_on,note)
    VALUES(v_user,pg_catalog.btrim(p_name),p_category,v_qty,NULLIF(pg_catalog.btrim(p_unit),''),v_cost,p_opened_on,p_note)
    RETURNING id INTO v_asset_id;
  INSERT INTO public.asset_valuations(user_id,asset_id,currency_code,value_amount_minor,valued_on,note,idempotency_key)
    VALUES(v_user,v_asset_id,'IRT',v_value,p_valued_on,p_note,p_idempotency_key);
  RETURN v_asset_id;
END; $$;

CREATE OR REPLACE FUNCTION public.update_asset_details(
  p_asset_id uuid,p_name text,p_category text,p_quantity text,p_unit text,
  p_cost_basis_minor text,p_opened_on date,p_note text
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid:=auth.uid(); v_asset public.assets%ROWTYPE; v_qty numeric; v_cost numeric;
  v_today date;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  IF p_name IS NULL OR pg_catalog.length(pg_catalog.btrim(p_name)) NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_NAME'; END IF;
  IF p_category IS NULL OR p_category NOT IN ('crypto','investment','gold_fx','other') THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_CATEGORY'; END IF;
  IF p_unit IS NOT NULL AND pg_catalog.length(pg_catalog.btrim(p_unit)) NOT BETWEEN 1 AND 40 THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_UNIT'; END IF;
  IF p_note IS NOT NULL AND pg_catalog.length(p_note)>2000 THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_NOTE'; END IF;
  v_today:=(pg_catalog.statement_timestamp() AT TIME ZONE 'Asia/Tehran')::date;
  IF p_opened_on IS NOT NULL AND p_opened_on>v_today THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_OPENED_DATE'; END IF;
  v_qty:=public._asset_parse_quantity(p_quantity); v_cost:=public._asset_parse_integer(p_cost_basis_minor,true);
  SELECT a.* INTO v_asset FROM public.assets a WHERE a.user_id=v_user AND a.id=p_asset_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='ASSET_NOT_FOUND'; END IF;
  IF v_asset.archived_at IS NOT NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='ASSET_ARCHIVED'; END IF;
  UPDATE public.assets SET name=pg_catalog.btrim(p_name),category=p_category,quantity=v_qty,
    unit=NULLIF(pg_catalog.btrim(p_unit),''),cost_basis_amount_minor=v_cost,opened_on=p_opened_on,note=p_note
    WHERE user_id=v_user AND id=p_asset_id;
  RETURN p_asset_id;
END; $$;

CREATE OR REPLACE FUNCTION public.add_asset_valuation(
  p_asset_id uuid,p_value_amount_minor text,p_valued_on date,p_note text,p_idempotency_key text
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid:=auth.uid(); v_asset public.assets%ROWTYPE; v_existing public.asset_valuations%ROWTYPE;
  v_value numeric; v_today date; v_id uuid;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  IF p_note IS NOT NULL AND pg_catalog.length(p_note)>2000 THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_NOTE'; END IF;
  IF p_idempotency_key IS NULL OR pg_catalog.length(pg_catalog.btrim(p_idempotency_key)) NOT BETWEEN 1 AND 180 THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_IDEMPOTENCY_KEY'; END IF;
  p_idempotency_key:=pg_catalog.btrim(p_idempotency_key);
  v_today:=(pg_catalog.statement_timestamp() AT TIME ZONE 'Asia/Tehran')::date;
  IF p_valued_on IS NULL OR p_valued_on>v_today+1 THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_VALUATION_DATE'; END IF;
  v_value:=public._asset_parse_integer(p_value_amount_minor,true);
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user::text||':asset-value:'||p_idempotency_key,0));
  SELECT x.* INTO v_existing FROM public.asset_valuations x WHERE x.user_id=v_user AND x.idempotency_key=p_idempotency_key;
  IF FOUND THEN
    IF v_existing.asset_id=p_asset_id AND v_existing.value_amount_minor=v_value
      AND v_existing.valued_on=p_valued_on AND v_existing.note IS NOT DISTINCT FROM p_note THEN
      IF v_existing.status='void' THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='ALREADY_VOID'; END IF;
      RETURN v_existing.id;
    END IF;
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='IDEMPOTENCY_KEY_REUSED';
  END IF;
  SELECT a.* INTO v_asset FROM public.assets a WHERE a.user_id=v_user AND a.id=p_asset_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='ASSET_NOT_FOUND'; END IF;
  IF v_asset.archived_at IS NOT NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='ASSET_ARCHIVED'; END IF;
  INSERT INTO public.asset_valuations(user_id,asset_id,currency_code,value_amount_minor,valued_on,note,idempotency_key)
    VALUES(v_user,p_asset_id,v_asset.currency_code,v_value,p_valued_on,p_note,p_idempotency_key)
    RETURNING id INTO v_id;
  RETURN v_id;
END; $$;

CREATE OR REPLACE FUNCTION public.void_asset_valuation(p_valuation_id uuid,p_void_reason text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid:=auth.uid(); v_asset_id uuid; v_val public.asset_valuations%ROWTYPE; v_time timestamptz:=pg_catalog.now();
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  IF p_void_reason IS NULL OR pg_catalog.length(pg_catalog.btrim(p_void_reason)) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_VOID_REASON'; END IF;
  SELECT x.asset_id INTO v_asset_id FROM public.asset_valuations x WHERE x.user_id=v_user AND x.id=p_valuation_id;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='VALUATION_NOT_FOUND'; END IF;
  PERFORM a.id FROM public.assets a WHERE a.user_id=v_user AND a.id=v_asset_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='ASSET_NOT_FOUND'; END IF;
  SELECT x.* INTO v_val FROM public.asset_valuations x WHERE x.user_id=v_user AND x.id=p_valuation_id FOR UPDATE;
  IF v_val.status='void' THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='ALREADY_VOID'; END IF;
  IF (SELECT count(*) FROM public.asset_valuations x WHERE x.user_id=v_user AND x.asset_id=v_asset_id AND x.status='active')<=1 THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='LAST_ACTIVE_VALUATION'; END IF;
  UPDATE public.asset_valuations SET status='void',voided_at=v_time,void_reason=pg_catalog.btrim(p_void_reason)
    WHERE user_id=v_user AND id=p_valuation_id;
  RETURN p_valuation_id;
END; $$;

CREATE OR REPLACE FUNCTION public.archive_asset(p_asset_id uuid,p_archive_reason text)
RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid:=auth.uid(); v_asset public.assets%ROWTYPE; v_time timestamptz:=pg_catalog.now();
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  IF p_archive_reason IS NULL OR pg_catalog.length(pg_catalog.btrim(p_archive_reason)) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_ARCHIVE_REASON'; END IF;
  SELECT a.* INTO v_asset FROM public.assets a WHERE a.user_id=v_user AND a.id=p_asset_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='ASSET_NOT_FOUND'; END IF;
  IF v_asset.archived_at IS NOT NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='ASSET_ARCHIVED'; END IF;
  UPDATE public.assets SET archived_at=v_time,archive_reason=pg_catalog.btrim(p_archive_reason)
    WHERE user_id=v_user AND id=p_asset_id;
  RETURN v_time;
END; $$;

REVOKE ALL ON FUNCTION public._asset_parse_integer(text,boolean) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public._asset_parse_quantity(text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.create_asset(text,text,text,text,text,date,text,text,date,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.update_asset_details(uuid,text,text,text,text,text,date,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.add_asset_valuation(uuid,text,date,text,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.void_asset_valuation(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.archive_asset(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.create_asset(text,text,text,text,text,date,text,text,date,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_asset_details(uuid,text,text,text,text,text,date,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.add_asset_valuation(uuid,text,date,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.void_asset_valuation(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.archive_asset(uuid,text) TO authenticated;
