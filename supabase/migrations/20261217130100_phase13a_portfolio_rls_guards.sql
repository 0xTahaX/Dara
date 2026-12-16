ALTER TABLE public.portfolio_trades ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portfolio_trades FORCE ROW LEVEL SECURITY;
ALTER TABLE public.trading_journal_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trading_journal_entries FORCE ROW LEVEL SECURITY;

CREATE POLICY portfolio_trades_select_owner ON public.portfolio_trades FOR SELECT TO authenticated
  USING (user_id=(SELECT auth.uid()));
CREATE POLICY trading_journal_select_owner ON public.trading_journal_entries FOR SELECT TO authenticated
  USING (user_id=(SELECT auth.uid()));

-- Expose only nonsensitive metadata directly; quantity, prices, fees and request keys go through RPCs.
GRANT SELECT(id,user_id,symbol,name,side,currency_code,trade_date,trade_status,voided_at,void_reason,created_at,updated_at)
  ON public.portfolio_trades TO authenticated;
GRANT SELECT(id,user_id,trade_id,entry_date,strategy,mental_state,thesis,notes,created_at,updated_at)
  ON public.trading_journal_entries TO authenticated;
REVOKE INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER
  ON public.portfolio_trades,public.trading_journal_entries FROM PUBLIC,anon,authenticated,service_role;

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

CREATE OR REPLACE FUNCTION public.guard_trading_journal_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  IF TG_OP='DELETE' THEN
    IF pg_catalog.pg_trigger_depth()>1 THEN RETURN OLD; END IF;
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='JOURNAL_DELETE_FORBIDDEN';
  END IF;
  IF ROW(NEW.id,NEW.user_id,NEW.trade_id,NEW.created_at)
     IS DISTINCT FROM ROW(OLD.id,OLD.user_id,OLD.trade_id,OLD.created_at) THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='IMMUTABLE_JOURNAL_IDENTITY';
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER portfolio_trades_guard_mutation BEFORE UPDATE OR DELETE ON public.portfolio_trades
  FOR EACH ROW EXECUTE FUNCTION public.guard_portfolio_trade_mutation();
CREATE TRIGGER trading_journal_guard_mutation BEFORE UPDATE OR DELETE ON public.trading_journal_entries
  FOR EACH ROW EXECUTE FUNCTION public.guard_trading_journal_mutation();

REVOKE ALL ON FUNCTION public.guard_portfolio_trade_mutation() FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.guard_trading_journal_mutation() FROM PUBLIC,anon,authenticated,service_role;
