-- DRAFT ONLY — Phase 17. Do not apply until the owner explicitly approves a DB change.
-- Forward migration: retain every current Nerkhsanj allowlisted symbol and add only
-- the three existing Nobitex spot symbols, so crypto asset marks remain provider-qualified.
BEGIN;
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
COMMIT;

-- Rollback (separate operator-approved transaction; restoring Phase 15 requires clearing
-- newly-supported crypto links first; review/announce this metadata loss before execution):
-- BEGIN;
-- UPDATE public.assets SET market_symbol=NULL
--   WHERE market_symbol IN ('nobitex:btc-rls','nobitex:eth-rls','nobitex:usdt-rls');
-- ALTER TABLE public.assets DROP CONSTRAINT assets_market_symbol_supported;
-- ALTER TABLE public.assets ADD CONSTRAINT assets_market_symbol_supported CHECK (
--   market_symbol IS NULL OR (
--     pg_catalog.length(market_symbol) BETWEEN 1 AND 64 AND market_symbol IN (
--       'nerkhsanj:dollar','nerkhsanj:euro','nerkhsanj:yuan','nerkhsanj:aed',
--       'nerkhsanj:lira','nerkhsanj:pound','nerkhsanj:cad','nerkhsanj:aud',
--       'nerkhsanj:chf','nerkhsanj:sar','nerkhsanj:qar','nerkhsanj:kwd',
--       'nerkhsanj:omr','nerkhsanj:iqd','nerkhsanj:afn','nerkhsanj:rub',
--       'nerkhsanj:inr','nerkhsanj:gold','nerkhsanj:gold24','nerkhsanj:coin',
--       'nerkhsanj:bahar','nerkhsanj:half','nerkhsanj:quarter','nerkhsanj:gram',
--       'nerkhsanj:mesghal','nerkhsanj:silver'
--     )
--   )
-- );
-- COMMIT;

-- Transaction smoke test (run only in an isolated DB after approval; never in production).
-- The valid updates test each new CHECK value. The invalid value must raise a check
-- violation; the deliberate ROLLBACK restores all rows even if assertions pass.
-- BEGIN;
-- DO $phase17_test$
-- DECLARE v_asset_id uuid;
-- BEGIN
--   SELECT id INTO v_asset_id FROM public.assets WHERE market_symbol IS NULL LIMIT 1;
--   IF v_asset_id IS NULL THEN RAISE EXCEPTION 'Fixture required: one asset with NULL market_symbol'; END IF;
--   UPDATE public.assets SET market_symbol='nobitex:btc-rls' WHERE id=v_asset_id;
--   UPDATE public.assets SET market_symbol='nobitex:eth-rls' WHERE id=v_asset_id;
--   UPDATE public.assets SET market_symbol='nobitex:usdt-rls' WHERE id=v_asset_id;
--   UPDATE public.assets SET market_symbol=NULL WHERE id=v_asset_id;
--   BEGIN
--     UPDATE public.assets SET market_symbol='unknown:provider-symbol' WHERE id=v_asset_id;
--     RAISE EXCEPTION 'Expected unsupported market symbol CHECK violation';
--   EXCEPTION WHEN check_violation THEN NULL;
--   END;
-- END;
-- $phase17_test$;
-- ROLLBACK;
