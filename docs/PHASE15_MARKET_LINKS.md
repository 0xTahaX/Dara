# Phase 15 — market links (migration applied)

Target: Dara development project `ubukhwyfqomoniicmrht` (`eu-central-1`).

Scope: retain only provider-qualified reference symbols; persist a market-derived portfolio mark only after the user confirms it. Asset quotes themselves are not stored. Asset valuations continue through the existing `add_asset_valuation` RPC with an explicit user confirmation and provenance note. No automatic asset valuation, trade close, ledger write, or cash change.

**Schema decision:** the applied Phase 13 table had no mark columns. The owner approved adding mark amount/date/provenance fields with this migration so the confirmed-mark workflow can be used. This additive schema change applies on the Dara development project only.

## Applied migration source (historical transaction-wrapped proposal; canonical file linked above): `20261217150000_phase15_market_links.sql`

```sql
BEGIN;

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

COMMIT;
```

## New stable error codes

`INVALID_MARKET_SYMBOL`, `UNSUPPORTED_MARKET_CURRENCY`, `TRADE_MARKET_SYMBOL_MISMATCH`, `INVALID_MARK_PRICE`, `INVALID_MARK_DATE`, `INVALID_MARK_PROVENANCE`, `TRADE_NOT_OPEN`, `MARKET_SYMBOL_REQUIRED`. Existing `UNAUTHORIZED`, `ASSET_NOT_FOUND`, `ASSET_ARCHIVED`, `TRADE_NOT_FOUND`, and `TRADE_VOIDED` are reused.

## Rollback draft (only before any user has saved a symbol or mark)

This rollback intentionally refuses to erase user-selected symbols or user-confirmed marks. If any are present, first export/resolve them with the owner; do not force rollback.

```sql
BEGIN;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.assets WHERE market_symbol IS NOT NULL)
     OR EXISTS (SELECT 1 FROM public.portfolio_trades
       WHERE market_symbol IS NOT NULL OR mark_price_per_unit_minor IS NOT NULL
          OR mark_price_on IS NOT NULL OR mark_price_source IS NOT NULL
          OR mark_price_fetched_at IS NOT NULL) THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='ROLLBACK_BLOCKED_MARKET_DATA_EXISTS';
  END IF;
END; $$;

DROP FUNCTION public.set_portfolio_trade_mark_price(uuid,text,text,date,text,timestamptz);
DROP FUNCTION public.get_portfolio_market_data();
DROP FUNCTION public.set_portfolio_trade_market_symbol(uuid,text,text);
DROP FUNCTION public.get_asset_market_symbols();
DROP FUNCTION public.set_asset_market_symbol(uuid,text,text);

-- Restore the original Phase 13 mutation guard exactly.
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
  IF OLD.trade_status=NEW.trade_status
     AND OLD.exit_price_per_unit_minor IS NOT DISTINCT FROM NEW.exit_price_per_unit_minor
     AND OLD.voided_at IS NULL AND NEW.voided_at IS NOT NULL
     AND NEW.void_reason IS NOT NULL THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='IMMUTABLE_TRADE_STATE';
END; $$;

ALTER TABLE public.assets DROP CONSTRAINT assets_market_symbol_supported;
ALTER TABLE public.assets DROP COLUMN market_symbol;
ALTER TABLE public.portfolio_trades
  DROP CONSTRAINT portfolio_trades_market_symbol_supported,
  DROP CONSTRAINT portfolio_trades_mark_price_shape,
  DROP COLUMN market_symbol,
  DROP COLUMN mark_price_per_unit_minor,
  DROP COLUMN mark_price_on,
  DROP COLUMN mark_price_source,
  DROP COLUMN mark_price_fetched_at;
COMMIT;
```

## Verification record

`supabase/tests/27-phase15-market-links.sql` checks all five RPCs are denied to `anon`; synthetic owner A can set/read only their supported symbols; owner B cannot set/read A's asset/trade; invalid sources are rejected; closed/void trades reject linking/mark writes; switching a trade symbol clears its former mark; marks require a symbol, valid IRT integer amount, nonfuture date and paired provenance; retrying the same confirmed mark is stable; direct authenticated DML remains denied; and no ledger rows change. It contains 31 authenticated assertions plus five anonymous-denial checks (36 total), including archived-asset refusal, USD/IRR rejection and exact BTC/ETH/USDT trade-symbol matching. The focused Phase 15 test passed 36/36 in a rollback-only transaction. The directly affected legacy asset/portfolio regressions also passed after migration: `22-assets-contract.sql` passed 26 lifecycle/security assertions plus four constraint assertions, and `24-portfolio-contract.sql` passed 21/21. The stale summary row in the portfolio SQL test was corrected from 17 to 21 and rerun. The complete legacy SQL suite was not rerun as part of this focused check.

**Applied to Dara development.** The registered Supabase migration is `20261217154626` (`20261217150000_phase15_market_links`). The canonical repository SQL is [`supabase/migrations/20261217150000_phase15_market_links.sql`](../supabase/migrations/20261217150000_phase15_market_links.sql). The approved migration was applied through `create_migration`; its schema/RPC catalog was verified read-only. `supabase/tests/27-phase15-market-links.sql` passed 36/36 checks in a transaction ending in `ROLLBACK`, and post-rollback inventory found no synthetic Auth users. This does not indicate a Production database deployment.
