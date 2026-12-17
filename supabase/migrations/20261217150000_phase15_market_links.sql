
-- Phase 15: owner-selected provider symbols and user-confirmed portfolio marks.
-- No quote values are stored for assets; valuation history remains the existing source of record.

ALTER TABLE public.assets
  ADD COLUMN market_symbol text NULL;
ALTER TABLE public.assets
  ADD CONSTRAINT assets_market_symbol_supported CHECK (
    market_symbol IS NULL OR (
      pg_catalog.length(market_symbol) BETWEEN 1 AND 64 AND market_symbol IN (
      'nerkhsanj:dollar','nerkhsanj:euro','nerkhsanj:yuan','nerkhsanj:aed',
      'nerkhsanj:lira','nerkhsanj:pound','nerkhsanj:cad','nerkhsanj:aud',
      'nerkhsanj:chf','nerkhsanj:sar','nerkhsanj:qar','nerkhsanj:kwd',
      'nerkhsanj:omr','nerkhsanj:iqd','nerkhsanj:afn','nerkhsanj:rub',
      'nerkhsanj:inr','nerkhsanj:gold','nerkhsanj:gold24','nerkhsanj:coin',
      'nerkhsanj:bahar','nerkhsanj:half','nerkhsanj:quarter','nerkhsanj:gram',
      'nerkhsanj:mesghal','nerkhsanj:silver'
      )
    )
  );

ALTER TABLE public.portfolio_trades
  ADD COLUMN market_symbol text NULL,
  ADD COLUMN mark_price_per_unit_minor numeric NULL,
  ADD COLUMN mark_price_on date NULL,
  ADD COLUMN mark_price_source text NULL,
  ADD COLUMN mark_price_fetched_at timestamptz NULL;
ALTER TABLE public.portfolio_trades
  ADD CONSTRAINT portfolio_trades_market_symbol_supported CHECK (
    market_symbol IS NULL OR (
      pg_catalog.length(market_symbol) BETWEEN 1 AND 64 AND market_symbol IN (
      'nobitex:btc-rls','nobitex:eth-rls','nobitex:usdt-rls'
      )
    )
  ),
  ADD CONSTRAINT portfolio_trades_mark_price_shape CHECK (
    (mark_price_per_unit_minor IS NULL AND mark_price_on IS NULL
      AND mark_price_source IS NULL AND mark_price_fetched_at IS NULL)
    OR
    (mark_price_per_unit_minor IS NOT NULL
      AND mark_price_per_unit_minor = pg_catalog.trunc(mark_price_per_unit_minor)
      AND mark_price_per_unit_minor > 0
      AND mark_price_per_unit_minor < 1e38::numeric
      AND mark_price_on IS NOT NULL
      AND (
        (mark_price_source IS NULL AND mark_price_fetched_at IS NULL)
        OR (mark_price_source = 'Nobitex' AND mark_price_fetched_at IS NOT NULL)
      )
    )
  );

-- Permit only these new metadata/mark changes through the existing immutable-trade guard.
-- Existing trade identity, cost, close, void, and journal behavior remains unchanged.
CREATE OR REPLACE FUNCTION public.guard_portfolio_trade_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  IF TG_OP='DELETE' THEN
    IF pg_catalog.pg_trigger_depth()>1 THEN RETURN OLD; END IF;
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='TRADE_DELETE_FORBIDDEN';
  END IF;
  IF OLD.voided_at IS NOT NULL THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='TRADE_ALREADY_VOID';
  END IF;
  IF ROW(NEW.id,NEW.user_id,NEW.symbol,NEW.name,NEW.side,NEW.quantity,
      NEW.price_per_unit_minor,NEW.fee_minor,NEW.currency_code,NEW.trade_date,
      NEW.idempotency_key,NEW.created_at)
     IS DISTINCT FROM ROW(OLD.id,OLD.user_id,OLD.symbol,OLD.name,OLD.side,OLD.quantity,
      OLD.price_per_unit_minor,OLD.fee_minor,OLD.currency_code,OLD.trade_date,
      OLD.idempotency_key,OLD.created_at) THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='IMMUTABLE_TRADE_FIELDS';
  END IF;
  IF OLD.trade_status='open' AND NEW.trade_status='closed'
     AND OLD.exit_price_per_unit_minor IS NULL
     AND NEW.exit_price_per_unit_minor IS NOT NULL
     AND NEW.voided_at IS NULL AND NEW.void_reason IS NULL THEN
    RETURN NEW;
  END IF;
  IF OLD.trade_status='open' AND NEW.trade_status='open'
     AND OLD.exit_price_per_unit_minor IS NOT DISTINCT FROM NEW.exit_price_per_unit_minor
     AND OLD.voided_at IS NOT DISTINCT FROM NEW.voided_at
     AND OLD.void_reason IS NOT DISTINCT FROM NEW.void_reason
     AND NEW.voided_at IS NULL THEN
    -- Symbol changes clear a now-unrelated stored mark in the same statement.
    -- Mark-only updates retain the assigned symbol.
    IF ROW(NEW.market_symbol,NEW.mark_price_per_unit_minor,NEW.mark_price_on,
           NEW.mark_price_source,NEW.mark_price_fetched_at)
       IS DISTINCT FROM
       ROW(OLD.market_symbol,OLD.mark_price_per_unit_minor,OLD.mark_price_on,
           OLD.mark_price_source,OLD.mark_price_fetched_at) THEN
      RETURN NEW;
    END IF;
  END IF;
  IF OLD.trade_status=NEW.trade_status
     AND OLD.exit_price_per_unit_minor IS NOT DISTINCT FROM NEW.exit_price_per_unit_minor
     AND OLD.voided_at IS NULL AND NEW.voided_at IS NOT NULL
     AND NEW.void_reason IS NOT NULL THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='IMMUTABLE_TRADE_STATE';
END; $$;

CREATE OR REPLACE FUNCTION public.set_asset_market_symbol(
  p_asset_id uuid, p_market_symbol text, p_currency_code text
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid:=auth.uid(); v_asset public.assets%ROWTYPE;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  IF p_currency_code IS DISTINCT FROM 'IRT' THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNSUPPORTED_MARKET_CURRENCY';
  END IF;
  IF p_market_symbol IS NOT NULL AND p_market_symbol NOT IN (
    'nerkhsanj:dollar','nerkhsanj:euro','nerkhsanj:yuan','nerkhsanj:aed',
    'nerkhsanj:lira','nerkhsanj:pound','nerkhsanj:cad','nerkhsanj:aud',
    'nerkhsanj:chf','nerkhsanj:sar','nerkhsanj:qar','nerkhsanj:kwd',
    'nerkhsanj:omr','nerkhsanj:iqd','nerkhsanj:afn','nerkhsanj:rub',
    'nerkhsanj:inr','nerkhsanj:gold','nerkhsanj:gold24','nerkhsanj:coin',
    'nerkhsanj:bahar','nerkhsanj:half','nerkhsanj:quarter','nerkhsanj:gram',
    'nerkhsanj:mesghal','nerkhsanj:silver'
  ) THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_MARKET_SYMBOL'; END IF;
  SELECT a.* INTO v_asset FROM public.assets a
    WHERE a.user_id=v_user AND a.id=p_asset_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='ASSET_NOT_FOUND'; END IF;
  IF v_asset.currency_code IS DISTINCT FROM 'IRT' THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNSUPPORTED_MARKET_CURRENCY';
  END IF;
  IF v_asset.archived_at IS NOT NULL THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='ASSET_ARCHIVED';
  END IF;
  UPDATE public.assets SET market_symbol=p_market_symbol
    WHERE user_id=v_user AND id=p_asset_id;
  RETURN p_asset_id;
END; $$;

-- Separate safe read RPCs avoid changing the existing get_assets/get_portfolio_trades return types.
CREATE OR REPLACE FUNCTION public.get_asset_market_symbols()
RETURNS TABLE(asset_id uuid, market_symbol text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid:=auth.uid();
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  RETURN QUERY SELECT a.id,a.market_symbol FROM public.assets a
    WHERE a.user_id=v_user AND a.archived_at IS NULL ORDER BY a.created_at DESC,a.id DESC;
END; $$;

CREATE OR REPLACE FUNCTION public.set_portfolio_trade_market_symbol(
  p_trade_id uuid, p_market_symbol text, p_currency_code text
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid:=auth.uid(); v_trade public.portfolio_trades%ROWTYPE;
  v_expected_symbol text;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  IF p_currency_code IS DISTINCT FROM 'IRT' THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNSUPPORTED_MARKET_CURRENCY';
  END IF;
  IF p_market_symbol IS NOT NULL AND p_market_symbol NOT IN (
    'nobitex:btc-rls','nobitex:eth-rls','nobitex:usdt-rls'
  ) THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_MARKET_SYMBOL'; END IF;
  SELECT t.* INTO v_trade FROM public.portfolio_trades t
    WHERE t.user_id=v_user AND t.id=p_trade_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='TRADE_NOT_FOUND'; END IF;
  IF v_trade.currency_code IS DISTINCT FROM 'IRT' THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNSUPPORTED_MARKET_CURRENCY';
  END IF;
  IF v_trade.voided_at IS NOT NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='TRADE_VOIDED'; END IF;
  IF v_trade.trade_status<>'open' THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='TRADE_NOT_OPEN'; END IF;
  v_expected_symbol:=CASE pg_catalog.upper(pg_catalog.btrim(v_trade.symbol))
    WHEN 'BTC' THEN 'nobitex:btc-rls'
    WHEN 'ETH' THEN 'nobitex:eth-rls'
    WHEN 'USDT' THEN 'nobitex:usdt-rls'
    ELSE NULL
  END;
  IF p_market_symbol IS NOT NULL
     AND (v_expected_symbol IS NULL OR p_market_symbol IS DISTINCT FROM v_expected_symbol) THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='TRADE_MARKET_SYMBOL_MISMATCH';
  END IF;
  IF v_trade.market_symbol IS DISTINCT FROM p_market_symbol THEN
    UPDATE public.portfolio_trades SET market_symbol=p_market_symbol,
      mark_price_per_unit_minor=NULL,mark_price_on=NULL,
      mark_price_source=NULL,mark_price_fetched_at=NULL
      WHERE user_id=v_user AND id=p_trade_id;
  END IF;
  RETURN p_trade_id;
END; $$;

CREATE OR REPLACE FUNCTION public.get_portfolio_market_data()
RETURNS TABLE(
  trade_id uuid,market_symbol text,trade_status text,
  mark_price_per_unit_minor text,mark_price_on date,
  mark_price_source text,mark_price_fetched_at timestamptz
) LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid:=auth.uid();
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  RETURN QUERY SELECT t.id,t.market_symbol,t.trade_status,
    t.mark_price_per_unit_minor::text,t.mark_price_on,
    t.mark_price_source,t.mark_price_fetched_at
    FROM public.portfolio_trades t
    WHERE t.user_id=v_user AND t.voided_at IS NULL
    ORDER BY t.trade_date DESC,t.created_at DESC,t.id DESC;
END; $$;

CREATE OR REPLACE FUNCTION public.set_portfolio_trade_mark_price(
  p_trade_id uuid,
  p_currency_code text,
  p_mark_price_per_unit_minor text,
  p_mark_price_on date,
  p_mark_price_source text DEFAULT NULL,
  p_mark_price_fetched_at timestamptz DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid:=auth.uid(); v_trade public.portfolio_trades%ROWTYPE;
  v_price numeric; v_expected_symbol text;
  v_today date:=(pg_catalog.statement_timestamp() AT TIME ZONE 'Asia/Tehran')::date;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  IF p_currency_code IS DISTINCT FROM 'IRT' THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNSUPPORTED_MARKET_CURRENCY';
  END IF;
  IF p_mark_price_per_unit_minor IS NULL THEN
    IF p_mark_price_on IS NOT NULL OR p_mark_price_source IS NOT NULL
       OR p_mark_price_fetched_at IS NOT NULL THEN
      RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_MARK_PRICE';
    END IF;
  ELSE
    BEGIN
      v_price:=public._portfolio_parse_integer(p_mark_price_per_unit_minor,false);
    EXCEPTION WHEN SQLSTATE 'P0001' THEN
      RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_MARK_PRICE';
    END;
    IF p_mark_price_on IS NULL OR p_mark_price_on>v_today THEN
      RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_MARK_DATE';
    END IF;
    IF (p_mark_price_source IS NULL)<>(p_mark_price_fetched_at IS NULL)
       OR (p_mark_price_source IS NOT NULL AND p_mark_price_source<>'Nobitex')
       OR (p_mark_price_fetched_at IS NOT NULL
           AND p_mark_price_fetched_at>pg_catalog.statement_timestamp()) THEN
      RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_MARK_PROVENANCE';
    END IF;
  END IF;
  SELECT t.* INTO v_trade FROM public.portfolio_trades t
    WHERE t.user_id=v_user AND t.id=p_trade_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='TRADE_NOT_FOUND'; END IF;
  IF v_trade.currency_code IS DISTINCT FROM 'IRT' THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNSUPPORTED_MARKET_CURRENCY';
  END IF;
  IF v_trade.voided_at IS NOT NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='TRADE_VOIDED'; END IF;
  IF v_trade.trade_status<>'open' THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='TRADE_NOT_OPEN'; END IF;
  v_expected_symbol:=CASE pg_catalog.upper(pg_catalog.btrim(v_trade.symbol))
    WHEN 'BTC' THEN 'nobitex:btc-rls'
    WHEN 'ETH' THEN 'nobitex:eth-rls'
    WHEN 'USDT' THEN 'nobitex:usdt-rls'
    ELSE NULL
  END;
  IF v_trade.market_symbol IS NULL AND p_mark_price_per_unit_minor IS NOT NULL THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='MARKET_SYMBOL_REQUIRED';
  END IF;
  IF p_mark_price_per_unit_minor IS NOT NULL
     AND (v_expected_symbol IS NULL OR v_trade.market_symbol IS DISTINCT FROM v_expected_symbol) THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='TRADE_MARKET_SYMBOL_MISMATCH';
  END IF;
  IF p_mark_price_source='Nobitex' AND v_trade.market_symbol NOT LIKE 'nobitex:%' THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_MARK_PROVENANCE';
  END IF;
  IF ROW(v_trade.mark_price_per_unit_minor,v_trade.mark_price_on,
         v_trade.mark_price_source,v_trade.mark_price_fetched_at)
     IS DISTINCT FROM
     ROW(v_price,p_mark_price_on,p_mark_price_source,p_mark_price_fetched_at) THEN
    UPDATE public.portfolio_trades SET
      mark_price_per_unit_minor=v_price,mark_price_on=p_mark_price_on,
      mark_price_source=p_mark_price_source,mark_price_fetched_at=p_mark_price_fetched_at
      WHERE user_id=v_user AND id=p_trade_id;
  END IF;
  RETURN p_trade_id;
END; $$;

REVOKE ALL ON FUNCTION public.set_asset_market_symbol(uuid,text,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.get_asset_market_symbols() FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.set_portfolio_trade_market_symbol(uuid,text,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.get_portfolio_market_data() FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.set_portfolio_trade_mark_price(uuid,text,text,date,text,timestamptz) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.set_asset_market_symbol(uuid,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_asset_market_symbols() TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_portfolio_trade_market_symbol(uuid,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_portfolio_market_data() TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_portfolio_trade_mark_price(uuid,text,text,date,text,timestamptz) TO authenticated;
