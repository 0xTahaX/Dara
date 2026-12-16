BEGIN;
INSERT INTO auth.users(id,aud,role,email,raw_app_meta_data,raw_user_meta_data)
VALUES
 ('16161616-1616-4616-8616-161616161616','authenticated','authenticated','phase13-portfolio-a@example.invalid','{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb),
 ('17171717-1717-4717-8717-171717171717','authenticated','authenticated','phase13-portfolio-b@example.invalid','{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb);
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"16161616-1616-4616-8616-161616161616","role":"authenticated","aud":"authenticated"}',true);
DO $$
DECLARE
  v_user uuid:='16161616-1616-4616-8616-161616161616';
  v_other uuid:='17171717-1717-4717-8717-171717171717';
  v_today date:=(pg_catalog.statement_timestamp() AT TIME ZONE 'Asia/Tehran')::date;
  v_trade uuid; v_retry uuid; v_closed uuid; v_journal uuid; v_retry_journal uuid; v_account uuid; v_other_trade uuid;
  v_error text; v_row record; v_balance_before text; v_balance_after text;
  v_tx_before integer; v_tx_after integer; v_checks integer:=0;
BEGIN
  v_account:=public.create_account('Portfolio isolated balance','cash','IRT','100000',NULL);
  SELECT balance_minor INTO v_balance_before FROM public.get_account_balances() WHERE account_id=v_account;
  SELECT count(*) INTO v_tx_before FROM public.transactions WHERE user_id=v_user;

  v_trade:=public.create_portfolio_trade('btc-usdt','Bitcoin','buy','0.007','1200000000','5000','IRT',v_today,'open',NULL,'portfolio-open-key');
  v_retry:=public.create_portfolio_trade('BTC-USDT','Bitcoin','buy','0.007','1200000000','5000','IRT',v_today,'open',NULL,'portfolio-open-key');
  IF v_trade<>v_retry THEN RAISE EXCEPTION 'trade idempotent retry changed id'; END IF; v_checks:=v_checks+1;
  v_error:=NULL; BEGIN
    PERFORM public.create_portfolio_trade('BTC-USDT','Bitcoin','buy','0.007','1200000001','5000','IRT',v_today,'open',NULL,'portfolio-open-key');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'IDEMPOTENCY_KEY_REUSED' THEN RAISE EXCEPTION 'idempotency conflict code %',v_error; END IF; v_checks:=v_checks+1;
  v_error:=NULL; BEGIN
    PERFORM public.create_portfolio_trade('BTC','Bitcoin','buy','0.0001','1200000000','0','IRT',v_today,'open',NULL,'portfolio-bad-scale');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'INVALID_QUANTITY' THEN RAISE EXCEPTION 'four-decimal quantity accepted: %',v_error; END IF; v_checks:=v_checks+1;
  v_error:=NULL; BEGIN
    PERFORM public.create_portfolio_trade('BTC','Bitcoin','buy','1','1200000000','0','USD',v_today,'open',NULL,'portfolio-bad-currency');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'CURRENCY_MISMATCH' THEN RAISE EXCEPTION 'non-IRT trade accepted: %',v_error; END IF; v_checks:=v_checks+1;

  v_closed:=public.close_portfolio_trade(v_trade,'1300000000');
  IF v_closed<>v_trade THEN RAISE EXCEPTION 'close returned a different id'; END IF; v_checks:=v_checks+1;
  v_retry:=public.close_portfolio_trade(v_trade,'1300000000');
  IF v_retry<>v_trade THEN RAISE EXCEPTION 'same-price close retry changed id'; END IF; v_checks:=v_checks+1;
  v_error:=NULL; BEGIN PERFORM public.close_portfolio_trade(v_trade,'1300000001');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'TRADE_ALREADY_CLOSED' THEN RAISE EXCEPTION 'closed trade was changed: %',v_error; END IF; v_checks:=v_checks+1;

  v_journal:=public.save_trading_journal_entry(v_trade,v_today,'breakout','آرام','thesis one','note one');
  v_retry_journal:=public.save_trading_journal_entry(v_trade,v_today,'mean reversion','متمرکز','thesis two','note two');
  IF v_journal<>v_retry_journal THEN RAISE EXCEPTION 'journal upsert changed id'; END IF; v_checks:=v_checks+1;
  SELECT * INTO v_row FROM public.get_portfolio_trades(false) WHERE trade_id=v_trade;
  IF v_row.trade_status<>'closed' OR v_row.quantity<>'0.007' OR v_row.price_per_unit_minor<>'1200000000'
     OR v_row.exit_price_per_unit_minor<>'1300000000' OR v_row.fee_minor<>'5000'
     OR v_row.journal->>'journal_id'<>v_journal::text
     OR v_row.journal->>'strategy'<>'mean reversion' THEN
    RAISE EXCEPTION 'read RPC contract mismatch: %',row_to_json(v_row);
  END IF; v_checks:=v_checks+1;
  IF (SELECT count(*) FROM public.trading_journal_entries WHERE user_id=v_user AND trade_id=v_trade)<>1 THEN
    RAISE EXCEPTION 'one-journal-entry-per-trade invariant failed'; END IF; v_checks:=v_checks+1;
  v_error:=NULL; BEGIN
    PERFORM public.save_trading_journal_entry(v_trade,v_today,NULL,NULL,NULL,NULL);
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'INVALID_JOURNAL_ENTRY' THEN RAISE EXCEPTION 'empty journal accepted: %',v_error; END IF; v_checks:=v_checks+1;

  v_retry:=public.create_portfolio_trade('ETH','Ethereum','sell','2.000','300000000','0','IRT',v_today,'closed','280000000','portfolio-closed-key');
  SELECT * INTO v_row FROM public.get_portfolio_trades(false) WHERE trade_id=v_retry;
  IF v_row.side<>'sell' OR v_row.trade_status<>'closed' OR v_row.exit_price_per_unit_minor<>'280000000'
     OR v_row.journal IS NOT NULL THEN RAISE EXCEPTION 'historical closed trade mapping failed'; END IF; v_checks:=v_checks+1;

  PERFORM pg_catalog.set_config('request.jwt.claims','{"sub":"17171717-1717-4717-8717-171717171717","role":"authenticated","aud":"authenticated"}',true);
  v_other_trade:=public.create_portfolio_trade('SOL','Solana','buy','1','50000000','0','IRT',v_today,'open',NULL,'other-owner-trade');
  PERFORM pg_catalog.set_config('request.jwt.claims','{"sub":"16161616-1616-4616-8616-161616161616","role":"authenticated","aud":"authenticated"}',true);
  v_error:=NULL; BEGIN PERFORM public.close_portfolio_trade(v_other_trade,'1');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'TRADE_NOT_FOUND' THEN RAISE EXCEPTION 'cross-owner close was not isolated: %',v_error; END IF; v_checks:=v_checks+1;
  IF EXISTS(SELECT 1 FROM public.get_portfolio_trades(true) WHERE trade_id=v_other_trade) THEN
    RAISE EXCEPTION 'cross-owner trade visible'; END IF; v_checks:=v_checks+1;

  PERFORM public.void_portfolio_trade(v_trade,'ثبت اشتباه');
  IF EXISTS(SELECT 1 FROM public.get_portfolio_trades(false) WHERE trade_id=v_trade)
     OR NOT EXISTS(SELECT 1 FROM public.get_portfolio_trades(true) WHERE trade_id=v_trade AND voided_at IS NOT NULL) THEN
    RAISE EXCEPTION 'void visibility/history behavior failed'; END IF; v_checks:=v_checks+1;
  v_error:=NULL; BEGIN PERFORM public.void_portfolio_trade(v_trade,'تکرار');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'TRADE_ALREADY_VOID' THEN RAISE EXCEPTION 'repeat void code %',v_error; END IF; v_checks:=v_checks+1;

  BEGIN EXECUTE 'SELECT price_per_unit_minor FROM public.portfolio_trades WHERE id='||quote_literal(v_retry);
    RAISE EXCEPTION 'sensitive trade amount was directly selectable';
  EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;
  BEGIN EXECUTE 'SELECT quantity FROM public.portfolio_trades WHERE id='||quote_literal(v_retry);
    RAISE EXCEPTION 'trade quantity was directly selectable';
  EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;
  BEGIN UPDATE public.portfolio_trades SET name='direct edit' WHERE id=v_retry;
    RAISE EXCEPTION 'direct trade update succeeded';
  EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;
  BEGIN UPDATE public.trading_journal_entries SET notes='direct edit' WHERE id=v_journal;
    RAISE EXCEPTION 'direct journal update succeeded';
  EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;

  SELECT balance_minor INTO v_balance_after FROM public.get_account_balances() WHERE account_id=v_account;
  SELECT count(*) INTO v_tx_after FROM public.transactions WHERE user_id=v_user;
  IF v_balance_before IS DISTINCT FROM v_balance_after OR v_tx_before<>v_tx_after THEN
    RAISE EXCEPTION 'portfolio operations affected account ledger/balance'; END IF; v_checks:=v_checks+1;
  IF v_checks<>21 THEN RAISE EXCEPTION 'expected 21 portfolio contract checks; got %',v_checks; END IF;
END $$;
RESET ROLE;
SELECT 17 AS checks,17 AS passed,0 AS failed;
ROLLBACK;
