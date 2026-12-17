CREATE OR REPLACE FUNCTION public._portfolio_parse_integer(p_value text,p_allow_zero boolean DEFAULT true)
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

CREATE OR REPLACE FUNCTION public._portfolio_parse_quantity(p_value text)
RETURNS numeric LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
DECLARE v numeric;
BEGIN
  IF p_value IS NULL OR p_value !~ '^(0|[1-9][0-9]*)(\.[0-9]{1,3})?$' THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_QUANTITY'; END IF;
  BEGIN v:=p_value::numeric; EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_QUANTITY'; END;
  IF v<=0 OR v>=1e38::numeric OR pg_catalog.scale(v)>3 THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_QUANTITY'; END IF;
  RETURN v;
END; $$;

CREATE OR REPLACE FUNCTION public.create_portfolio_trade(
  p_symbol text,p_name text,p_side text,p_quantity text,p_price_per_unit_minor text,
  p_fee_minor text,p_currency_code text,p_trade_date date,p_trade_status text,
  p_exit_price_per_unit_minor text,p_idempotency_key text
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid:=auth.uid(); v_trade_id uuid; v_existing public.portfolio_trades%ROWTYPE;
  v_symbol text; v_name text; v_quantity numeric; v_price numeric; v_fee numeric; v_exit numeric;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  IF p_symbol IS NULL OR pg_catalog.length(pg_catalog.btrim(p_symbol)) NOT BETWEEN 1 AND 20
     OR pg_catalog.btrim(p_symbol) !~* '^[A-Z0-9._-]+$' THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_SYMBOL'; END IF;
  IF p_name IS NULL OR pg_catalog.length(pg_catalog.btrim(p_name)) NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_NAME'; END IF;
  IF p_side IS NULL OR p_side NOT IN ('buy','sell') THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_SIDE'; END IF;
  IF p_currency_code IS DISTINCT FROM 'IRT' THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='CURRENCY_MISMATCH'; END IF;
  IF p_trade_date IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_DATE'; END IF;
  IF p_trade_status IS NULL OR p_trade_status NOT IN ('open','closed') THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_TRADE_STATUS'; END IF;
  IF (p_trade_status='open' AND p_exit_price_per_unit_minor IS NOT NULL)
     OR (p_trade_status='closed' AND p_exit_price_per_unit_minor IS NULL) THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_TRADE_STATE'; END IF;
  IF p_idempotency_key IS NULL OR pg_catalog.length(pg_catalog.btrim(p_idempotency_key)) NOT BETWEEN 1 AND 180 THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_IDEMPOTENCY_KEY'; END IF;
  p_idempotency_key:=pg_catalog.btrim(p_idempotency_key);
  v_symbol:=pg_catalog.upper(pg_catalog.btrim(p_symbol));
  v_name:=pg_catalog.btrim(p_name);
  v_quantity:=public._portfolio_parse_quantity(p_quantity);
  v_price:=public._portfolio_parse_integer(p_price_per_unit_minor,false);
  v_fee:=public._portfolio_parse_integer(p_fee_minor,true);
  IF p_exit_price_per_unit_minor IS NOT NULL THEN
    v_exit:=public._portfolio_parse_integer(p_exit_price_per_unit_minor,false);
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user::text||':portfolio-create:'||p_idempotency_key,0));
  SELECT t.* INTO v_existing FROM public.portfolio_trades t
    WHERE t.user_id=v_user AND t.idempotency_key=p_idempotency_key;
  IF FOUND THEN
    IF v_existing.symbol=v_symbol AND v_existing.name=v_name AND v_existing.side=p_side
       AND v_existing.quantity=v_quantity AND v_existing.price_per_unit_minor=v_price
       AND v_existing.fee_minor=v_fee AND v_existing.currency_code=p_currency_code
       AND v_existing.trade_date=p_trade_date AND v_existing.trade_status=p_trade_status
       AND v_existing.exit_price_per_unit_minor IS NOT DISTINCT FROM v_exit THEN
      RETURN v_existing.id;
    END IF;
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='IDEMPOTENCY_KEY_REUSED';
  END IF;
  INSERT INTO public.portfolio_trades(
    user_id,symbol,name,side,quantity,price_per_unit_minor,fee_minor,currency_code,
    trade_date,trade_status,exit_price_per_unit_minor,idempotency_key
  ) VALUES(
    v_user,v_symbol,v_name,p_side,v_quantity,v_price,v_fee,p_currency_code,
    p_trade_date,p_trade_status,v_exit,p_idempotency_key
  ) RETURNING id INTO v_trade_id;
  RETURN v_trade_id;
END; $$;

CREATE OR REPLACE FUNCTION public.close_portfolio_trade(p_trade_id uuid,p_exit_price_per_unit_minor text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid:=auth.uid(); v_trade public.portfolio_trades%ROWTYPE; v_exit numeric;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  v_exit:=public._portfolio_parse_integer(p_exit_price_per_unit_minor,false);
  SELECT t.* INTO v_trade FROM public.portfolio_trades t
    WHERE t.user_id=v_user AND t.id=p_trade_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='TRADE_NOT_FOUND'; END IF;
  IF v_trade.voided_at IS NOT NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='TRADE_VOIDED'; END IF;
  IF v_trade.trade_status='closed' THEN
    IF v_trade.exit_price_per_unit_minor=v_exit THEN RETURN p_trade_id; END IF;
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='TRADE_ALREADY_CLOSED';
  END IF;
  UPDATE public.portfolio_trades SET trade_status='closed',exit_price_per_unit_minor=v_exit
    WHERE user_id=v_user AND id=p_trade_id;
  RETURN p_trade_id;
END; $$;

CREATE OR REPLACE FUNCTION public.void_portfolio_trade(p_trade_id uuid,p_void_reason text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid:=auth.uid(); v_trade public.portfolio_trades%ROWTYPE;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  IF p_void_reason IS NULL OR pg_catalog.length(pg_catalog.btrim(p_void_reason)) NOT BETWEEN 1 AND 500 THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_VOID_REASON'; END IF;
  SELECT t.* INTO v_trade FROM public.portfolio_trades t
    WHERE t.user_id=v_user AND t.id=p_trade_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='TRADE_NOT_FOUND'; END IF;
  IF v_trade.voided_at IS NOT NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='TRADE_ALREADY_VOID'; END IF;
  UPDATE public.portfolio_trades SET voided_at=pg_catalog.now(),void_reason=pg_catalog.btrim(p_void_reason)
    WHERE user_id=v_user AND id=p_trade_id;
  RETURN p_trade_id;
END; $$;

CREATE OR REPLACE FUNCTION public.save_trading_journal_entry(
  p_trade_id uuid,p_entry_date date,p_strategy text,p_mental_state text,p_thesis text,p_notes text
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid:=auth.uid(); v_entry_id uuid; v_trade public.portfolio_trades%ROWTYPE;
  v_strategy text:=NULLIF(pg_catalog.btrim(p_strategy),'');
  v_mental_state text:=NULLIF(pg_catalog.btrim(p_mental_state),'');
  v_thesis text:=NULLIF(pg_catalog.btrim(p_thesis),'');
  v_notes text:=NULLIF(pg_catalog.btrim(p_notes),'');
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  IF p_entry_date IS NULL OR (v_strategy IS NULL AND v_mental_state IS NULL AND v_thesis IS NULL AND v_notes IS NULL)
     OR (v_strategy IS NOT NULL AND pg_catalog.length(v_strategy)>120)
     OR (v_mental_state IS NOT NULL AND pg_catalog.length(v_mental_state)>120)
     OR (v_thesis IS NOT NULL AND pg_catalog.length(v_thesis)>2000)
     OR (v_notes IS NOT NULL AND pg_catalog.length(v_notes)>4000) THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_JOURNAL_ENTRY'; END IF;
  SELECT t.* INTO v_trade FROM public.portfolio_trades t
    WHERE t.user_id=v_user AND t.id=p_trade_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='TRADE_NOT_FOUND'; END IF;
  IF v_trade.voided_at IS NOT NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='TRADE_VOIDED'; END IF;
  INSERT INTO public.trading_journal_entries(user_id,trade_id,entry_date,strategy,mental_state,thesis,notes)
    VALUES(v_user,p_trade_id,p_entry_date,v_strategy,v_mental_state,v_thesis,v_notes)
    ON CONFLICT(user_id,trade_id) DO UPDATE SET
      entry_date=EXCLUDED.entry_date,strategy=EXCLUDED.strategy,
      mental_state=EXCLUDED.mental_state,thesis=EXCLUDED.thesis,notes=EXCLUDED.notes
    RETURNING id INTO v_entry_id;
  RETURN v_entry_id;
END; $$;

REVOKE ALL ON FUNCTION public._portfolio_parse_integer(text,boolean) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public._portfolio_parse_quantity(text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.create_portfolio_trade(text,text,text,text,text,text,text,date,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.close_portfolio_trade(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.void_portfolio_trade(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.save_trading_journal_entry(uuid,date,text,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.create_portfolio_trade(text,text,text,text,text,text,text,date,text,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.close_portfolio_trade(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.void_portfolio_trade(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_trading_journal_entry(uuid,date,text,text,text,text) TO authenticated;
