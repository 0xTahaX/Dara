-- Mirror of the migration applied to Dara Development as
-- 20261219213330_phase17_assets_crypto_symbols; canonical migration is under
-- supabase/migrations. Migration tool owns the transaction; no BEGIN/COMMIT.
ALTER TABLE public.assets
  DROP CONSTRAINT assets_market_symbol_supported;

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
        'nerkhsanj:mesghal','nerkhsanj:silver',
        'nobitex:btc-rls','nobitex:eth-rls','nobitex:usdt-rls'
      )
    )
  );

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
    'nerkhsanj:mesghal','nerkhsanj:silver',
    'nobitex:btc-rls','nobitex:eth-rls','nobitex:usdt-rls'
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

REVOKE ALL ON FUNCTION public.set_asset_market_symbol(uuid,text,text)
  FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.set_asset_market_symbol(uuid,text,text)
  TO authenticated;
