-- Requires the Phase 15 market-links migration to be applied first.
-- Synthetic rows are wrapped in a transaction and rolled back after this test.
BEGIN;
INSERT INTO auth.users(id,aud,role,email,raw_app_meta_data,raw_user_meta_data)
VALUES
 ('18181818-1818-4818-8818-181818181818','authenticated','authenticated','phase15-market-a@example.invalid','{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb),
 ('19191919-1919-4919-8919-191919191919','authenticated','authenticated','phase15-market-b@example.invalid','{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb);
SET LOCAL ROLE anon;
DO $$
BEGIN
  BEGIN PERFORM public.set_asset_market_symbol(NULL,NULL,NULL); RAISE EXCEPTION 'anon asset setter allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM public.get_asset_market_symbols(); RAISE EXCEPTION 'anon asset read allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM public.set_portfolio_trade_market_symbol(NULL,NULL,NULL); RAISE EXCEPTION 'anon trade setter allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM public.get_portfolio_market_data(); RAISE EXCEPTION 'anon trade read allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM public.set_portfolio_trade_mark_price(NULL,NULL,NULL,NULL,NULL,NULL); RAISE EXCEPTION 'anon mark setter allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"18181818-1818-4818-8818-181818181818","role":"authenticated","aud":"authenticated"}',true);
DO $$
DECLARE
  v_user uuid:='18181818-1818-4818-8818-181818181818';
  v_other uuid:='19191919-1919-4919-8919-191919191919';
  v_today date:=(pg_catalog.statement_timestamp() AT TIME ZONE 'Asia/Tehran')::date;
  v_asset uuid; v_archived_asset uuid; v_trade uuid; v_eth_trade uuid;
  v_usdt_trade uuid; v_void_trade uuid; v_other_trade uuid;
  v_error text; v_symbol text; v_row record; v_checks integer:=0;
  v_tx_before integer; v_tx_after integer;
BEGIN
  SELECT count(*) INTO v_tx_before FROM public.transactions WHERE user_id=v_user;
  v_asset:=public.create_asset('Gold test','gold_fx','2','gram','1000000',v_today-10,
    NULL,'1100000',v_today,'phase15-asset-key');
  PERFORM public.set_asset_market_symbol(v_asset,'nerkhsanj:gold','IRT');
  SELECT market_symbol INTO v_symbol FROM public.get_asset_market_symbols() WHERE asset_id=v_asset;
  IF v_symbol IS DISTINCT FROM 'nerkhsanj:gold' THEN RAISE EXCEPTION 'asset market symbol read mismatch'; END IF;
  v_checks:=v_checks+1;
  v_error:=NULL; BEGIN PERFORM public.set_asset_market_symbol(v_asset,'nerkhsanj:gold','USD');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'UNSUPPORTED_MARKET_CURRENCY' THEN RAISE EXCEPTION 'USD asset link accepted: %',v_error; END IF;
  v_checks:=v_checks+1;
  v_error:=NULL; BEGIN PERFORM public.set_asset_market_symbol(v_asset,'nerkhsanj:gold','IRR');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'UNSUPPORTED_MARKET_CURRENCY' THEN RAISE EXCEPTION 'IRR asset link accepted: %',v_error; END IF;
  v_checks:=v_checks+1;
  PERFORM public.set_asset_market_symbol(v_asset,'nobitex:btc-rls','IRT');
  PERFORM public.set_asset_market_symbol(v_asset,'nobitex:eth-rls','IRT');
  PERFORM public.set_asset_market_symbol(v_asset,'nobitex:usdt-rls','IRT');
  SELECT market_symbol INTO v_symbol FROM public.get_asset_market_symbols() WHERE asset_id=v_asset;
  IF v_symbol IS DISTINCT FROM 'nobitex:usdt-rls' THEN RAISE EXCEPTION 'crypto asset allowlist result mismatch'; END IF;
  v_checks:=v_checks+1;
  v_error:=NULL; BEGIN PERFORM public.set_asset_market_symbol(v_asset,'nobitex:unknown-rls','IRT');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'INVALID_MARKET_SYMBOL' THEN RAISE EXCEPTION 'unknown asset source accepted: %',v_error; END IF;
  v_checks:=v_checks+1;
  v_archived_asset:=public.create_asset('Archived gold test','gold_fx','1','gram','1000000',v_today-10,
    NULL,'1100000',v_today,'phase15-archived-asset-key');
  PERFORM public.archive_asset(v_archived_asset,'synthetic Phase 15 archived asset');
  v_error:=NULL; BEGIN
    PERFORM public.set_asset_market_symbol(v_archived_asset,'nerkhsanj:gold','IRT');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'ASSET_ARCHIVED' THEN RAISE EXCEPTION 'archived asset linked: %',v_error; END IF;
  v_checks:=v_checks+1;

  v_trade:=public.create_portfolio_trade('BTC','Bitcoin','buy','0.5','2000000','0','IRT',v_today,'open',NULL,'phase15-trade-key');
  PERFORM public.set_portfolio_trade_market_symbol(v_trade,'nobitex:btc-rls','IRT');
  SELECT * INTO v_row FROM public.get_portfolio_market_data() WHERE trade_id=v_trade;
  IF v_row.market_symbol IS DISTINCT FROM 'nobitex:btc-rls' OR v_row.trade_status<>'open'
     OR v_row.mark_price_per_unit_minor IS NOT NULL THEN RAISE EXCEPTION 'trade market read mismatch'; END IF;
  v_checks:=v_checks+1;
  v_error:=NULL; BEGIN PERFORM public.set_portfolio_trade_market_symbol(v_trade,'nobitex:btc-rls','USD');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'UNSUPPORTED_MARKET_CURRENCY' THEN RAISE EXCEPTION 'USD trade link accepted: %',v_error; END IF;
  v_checks:=v_checks+1;
  v_error:=NULL; BEGIN PERFORM public.set_portfolio_trade_market_symbol(v_trade,'nobitex:btc-rls','IRR');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'UNSUPPORTED_MARKET_CURRENCY' THEN RAISE EXCEPTION 'IRR trade link accepted: %',v_error; END IF;
  v_checks:=v_checks+1;
  v_error:=NULL; BEGIN PERFORM public.set_portfolio_trade_market_symbol(v_trade,'nobitex:eth-rls','IRT');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'TRADE_MARKET_SYMBOL_MISMATCH' THEN RAISE EXCEPTION 'ETH market linked to BTC trade: %',v_error; END IF;
  v_checks:=v_checks+1;
  v_eth_trade:=public.create_portfolio_trade('ETH','Ethereum','buy','1','2000000','0','IRT',v_today,'open',NULL,'phase15-eth-key');
  PERFORM public.set_portfolio_trade_market_symbol(v_eth_trade,'nobitex:eth-rls','IRT');
  SELECT market_symbol INTO v_symbol FROM public.get_portfolio_market_data() WHERE trade_id=v_eth_trade;
  IF v_symbol IS DISTINCT FROM 'nobitex:eth-rls' THEN RAISE EXCEPTION 'ETH mapping rejected or changed'; END IF;
  v_checks:=v_checks+1;
  v_usdt_trade:=public.create_portfolio_trade('USDT','Tether','buy','1','100000','0','IRT',v_today,'open',NULL,'phase15-usdt-key');
  PERFORM public.set_portfolio_trade_market_symbol(v_usdt_trade,'nobitex:usdt-rls','IRT');
  SELECT market_symbol INTO v_symbol FROM public.get_portfolio_market_data() WHERE trade_id=v_usdt_trade;
  IF v_symbol IS DISTINCT FROM 'nobitex:usdt-rls' THEN RAISE EXCEPTION 'USDT mapping rejected or changed'; END IF;
  v_checks:=v_checks+1;
  PERFORM public.set_portfolio_trade_mark_price(v_trade,'IRT','294511',v_today,'Nobitex',pg_catalog.statement_timestamp());
  SELECT * INTO v_row FROM public.get_portfolio_market_data() WHERE trade_id=v_trade;
  IF v_row.mark_price_per_unit_minor IS DISTINCT FROM '294511' OR v_row.mark_price_on IS DISTINCT FROM v_today
     OR v_row.mark_price_source IS DISTINCT FROM 'Nobitex' OR v_row.mark_price_fetched_at IS NULL THEN
    RAISE EXCEPTION 'confirmed mark read/provenance mismatch'; END IF;
  v_checks:=v_checks+1;
  v_error:=NULL; BEGIN PERFORM public.set_portfolio_trade_mark_price(v_trade,'USD','294511',v_today,'Nobitex',pg_catalog.statement_timestamp());
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'UNSUPPORTED_MARKET_CURRENCY' THEN RAISE EXCEPTION 'USD mark accepted: %',v_error; END IF;
  v_checks:=v_checks+1;
  v_error:=NULL; BEGIN PERFORM public.set_portfolio_trade_mark_price(v_trade,'IRR','294511',v_today,'Nobitex',pg_catalog.statement_timestamp());
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'UNSUPPORTED_MARKET_CURRENCY' THEN RAISE EXCEPTION 'IRR mark accepted: %',v_error; END IF;
  v_checks:=v_checks+1;
  PERFORM public.set_portfolio_trade_mark_price(v_trade,'IRT','294511',v_today,'Nobitex',pg_catalog.statement_timestamp());
  SELECT * INTO v_row FROM public.get_portfolio_market_data() WHERE trade_id=v_trade;
  IF v_row.mark_price_per_unit_minor IS DISTINCT FROM '294511' OR v_row.mark_price_on IS DISTINCT FROM v_today
     OR v_row.mark_price_source IS DISTINCT FROM 'Nobitex' THEN RAISE EXCEPTION 'same mark setter retry changed result'; END IF;
  v_checks:=v_checks+1;
  v_error:=NULL; BEGIN
    PERFORM public.set_portfolio_trade_mark_price(v_trade,'IRT','1.5',v_today,'Nobitex',pg_catalog.statement_timestamp());
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'INVALID_MARK_PRICE' THEN RAISE EXCEPTION 'fractional mark price accepted: %',v_error; END IF;
  v_checks:=v_checks+1;
  v_error:=NULL; BEGIN
    PERFORM public.set_portfolio_trade_mark_price(v_trade,'IRT','294511',v_today+1,'Nobitex',pg_catalog.statement_timestamp());
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'INVALID_MARK_DATE' THEN RAISE EXCEPTION 'future mark date accepted: %',v_error; END IF;
  v_checks:=v_checks+1;
  v_error:=NULL; BEGIN
    PERFORM public.set_portfolio_trade_mark_price(v_trade,'IRT','294511',v_today,'FakeProvider',pg_catalog.statement_timestamp());
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'INVALID_MARK_PROVENANCE' THEN RAISE EXCEPTION 'invalid mark source accepted: %',v_error; END IF;
  v_checks:=v_checks+1;

  v_error:=NULL; BEGIN
    PERFORM public.set_portfolio_trade_market_symbol(v_trade,'nobitex:eth-rls','IRT');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'TRADE_MARKET_SYMBOL_MISMATCH' THEN RAISE EXCEPTION 'BTC trade accepted ETH market: %',v_error; END IF;
  v_checks:=v_checks+1;
  PERFORM public.set_portfolio_trade_market_symbol(v_trade,NULL,'IRT');
  SELECT * INTO v_row FROM public.get_portfolio_market_data() WHERE trade_id=v_trade;
  IF v_row.market_symbol IS NOT NULL OR v_row.mark_price_per_unit_minor IS NOT NULL
     OR v_row.mark_price_on IS NOT NULL OR v_row.mark_price_source IS NOT NULL THEN
    RAISE EXCEPTION 'clearing trade market did not clear mark'; END IF;
  v_checks:=v_checks+1;
  PERFORM public.set_portfolio_trade_market_symbol(v_trade,'nobitex:btc-rls','IRT');
  SELECT * INTO v_row FROM public.get_portfolio_market_data() WHERE trade_id=v_trade;
  IF v_row.market_symbol IS DISTINCT FROM 'nobitex:btc-rls' OR v_row.mark_price_per_unit_minor IS NOT NULL THEN
    RAISE EXCEPTION 'relinking trade restored a stale mark'; END IF;
  v_checks:=v_checks+1;
  v_error:=NULL; BEGIN
    PERFORM public.set_portfolio_trade_mark_price(v_trade,'IRT','294511',v_today,'Nobitex',NULL);
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'INVALID_MARK_PROVENANCE' THEN RAISE EXCEPTION 'unpaired source/fetch time accepted: %',v_error; END IF;
  v_checks:=v_checks+1;
  PERFORM public.set_portfolio_trade_market_symbol(v_trade,NULL,'IRT');
  v_error:=NULL; BEGIN
    PERFORM public.set_portfolio_trade_mark_price(v_trade,'IRT','294511',v_today,NULL,NULL);
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'MARKET_SYMBOL_REQUIRED' THEN RAISE EXCEPTION 'mark without market symbol accepted: %',v_error; END IF;
  v_checks:=v_checks+1;

  v_void_trade:=public.create_portfolio_trade('ETH','Ethereum','buy','1','1000000','0','IRT',v_today,'open',NULL,'phase15-void-key');
  PERFORM public.void_portfolio_trade(v_void_trade,'synthetic test void');
  v_error:=NULL; BEGIN
    PERFORM public.set_portfolio_trade_market_symbol(v_void_trade,'nobitex:eth-rls','IRT');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'TRADE_VOIDED' THEN RAISE EXCEPTION 'void trade accepted market edit: %',v_error; END IF;
  v_checks:=v_checks+1;
  PERFORM public.close_portfolio_trade(v_trade,'3000000');
  v_error:=NULL; BEGIN
    PERFORM public.set_portfolio_trade_market_symbol(v_trade,'nobitex:btc-rls','IRT');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'TRADE_NOT_OPEN' THEN RAISE EXCEPTION 'closed trade accepted market edit: %',v_error; END IF;
  v_checks:=v_checks+1;

  PERFORM pg_catalog.set_config('request.jwt.claims','{"sub":"19191919-1919-4919-8919-191919191919","role":"authenticated","aud":"authenticated"}',true);
  v_other_trade:=public.create_portfolio_trade('SOL','Solana','buy','1','100000','0','IRT',v_today,'open',NULL,'phase15-owner-b-key');
  IF EXISTS(SELECT 1 FROM public.get_asset_market_symbols() WHERE asset_id=v_asset)
     OR EXISTS(SELECT 1 FROM public.get_portfolio_market_data() WHERE trade_id=v_trade) THEN
    RAISE EXCEPTION 'cross-owner market data visible'; END IF;
  v_checks:=v_checks+1;
  v_error:=NULL; BEGIN PERFORM public.set_asset_market_symbol(v_asset,'nerkhsanj:dollar','IRT');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'ASSET_NOT_FOUND' THEN RAISE EXCEPTION 'cross-owner asset update not isolated: %',v_error; END IF;
  v_checks:=v_checks+1;
  v_error:=NULL; BEGIN PERFORM public.set_portfolio_trade_market_symbol(v_trade,'nobitex:btc-rls','IRT');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'TRADE_NOT_FOUND' THEN RAISE EXCEPTION 'cross-owner trade update not isolated: %',v_error; END IF;
  v_checks:=v_checks+1;

  PERFORM pg_catalog.set_config('request.jwt.claims','{"sub":"18181818-1818-4818-8818-181818181818","role":"authenticated","aud":"authenticated"}',true);
  BEGIN UPDATE public.assets SET market_symbol='nerkhsanj:dollar' WHERE id=v_asset;
    RAISE EXCEPTION 'direct asset market-symbol DML succeeded';
  EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;
  BEGIN UPDATE public.portfolio_trades SET mark_price_per_unit_minor=1 WHERE id=v_trade;
    RAISE EXCEPTION 'direct trade mark DML succeeded';
  EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;
  SELECT count(*) INTO v_tx_after FROM public.transactions WHERE user_id=v_user;
  IF v_tx_before<>v_tx_after THEN RAISE EXCEPTION 'market link/mark changed ledger rows'; END IF;
  v_checks:=v_checks+1;
  IF v_checks<>32 THEN RAISE EXCEPTION 'expected 32 authenticated market-link assertions; got %',v_checks; END IF;
END $$;
RESET ROLE;
SELECT 37 AS checks,37 AS passed,0 AS failed;
ROLLBACK;
