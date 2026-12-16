-- User-entered portfolio trades and one structured journal entry per trade.
CREATE TABLE public.portfolio_trades (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  symbol text NOT NULL,
  name text NOT NULL,
  side text NOT NULL,
  quantity numeric NOT NULL,
  price_per_unit_minor numeric NOT NULL,
  fee_minor numeric NOT NULL DEFAULT 0,
  currency_code text NOT NULL DEFAULT 'IRT',
  trade_date date NOT NULL,
  trade_status text NOT NULL DEFAULT 'open',
  exit_price_per_unit_minor numeric NULL,
  idempotency_key text NOT NULL,
  voided_at timestamptz NULL,
  void_reason text NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT portfolio_trades_symbol_shape CHECK (
    symbol=pg_catalog.upper(pg_catalog.btrim(symbol))
    AND symbol ~ '^[A-Z0-9._-]{1,20}$'
  ),
  CONSTRAINT portfolio_trades_name_shape CHECK (
    pg_catalog.length(pg_catalog.btrim(name)) BETWEEN 1 AND 120
  ),
  CONSTRAINT portfolio_trades_side_check CHECK (side IN ('buy','sell')),
  CONSTRAINT portfolio_trades_quantity_shape CHECK (
    quantity > 0 AND quantity < 1e38::numeric AND pg_catalog.scale(quantity)<=3
  ),
  CONSTRAINT portfolio_trades_price_integer_positive CHECK (
    price_per_unit_minor=pg_catalog.trunc(price_per_unit_minor)
    AND price_per_unit_minor > 0 AND price_per_unit_minor < 1e38::numeric
  ),
  CONSTRAINT portfolio_trades_fee_integer_nonnegative CHECK (
    fee_minor=pg_catalog.trunc(fee_minor)
    AND fee_minor >= 0 AND fee_minor < 1e38::numeric
  ),
  CONSTRAINT portfolio_trades_currency_supported CHECK (
    currency_code IN ('IRT','USD','EUR','AED','USDT','BTC','ETH')
  ),
  CONSTRAINT portfolio_trades_currency_irt_only CHECK (currency_code='IRT'),
  CONSTRAINT portfolio_trades_status_exit_shape CHECK (
    (trade_status='open' AND exit_price_per_unit_minor IS NULL)
    OR (trade_status='closed' AND exit_price_per_unit_minor IS NOT NULL
      AND exit_price_per_unit_minor=pg_catalog.trunc(exit_price_per_unit_minor)
      AND exit_price_per_unit_minor > 0 AND exit_price_per_unit_minor < 1e38::numeric)
  ),
  CONSTRAINT portfolio_trades_idempotency_key_shape CHECK (
    pg_catalog.length(pg_catalog.btrim(idempotency_key)) BETWEEN 1 AND 180
  ),
  CONSTRAINT portfolio_trades_void_shape CHECK (
    (voided_at IS NULL AND void_reason IS NULL)
    OR (voided_at IS NOT NULL AND void_reason IS NOT NULL
      AND pg_catalog.length(pg_catalog.btrim(void_reason)) BETWEEN 1 AND 500)
  ),
  CONSTRAINT portfolio_trades_owner_id_uq UNIQUE (user_id,id),
  CONSTRAINT portfolio_trades_owner_id_currency_uq UNIQUE (user_id,id,currency_code),
  CONSTRAINT portfolio_trades_owner_idempotency_uq UNIQUE (user_id,idempotency_key)
);
CREATE INDEX portfolio_trades_user_date_idx
  ON public.portfolio_trades(user_id,trade_date DESC,id DESC);
CREATE INDEX portfolio_trades_user_symbol_date_idx
  ON public.portfolio_trades(user_id,symbol,trade_date DESC,id DESC);
CREATE INDEX portfolio_trades_user_status_idx
  ON public.portfolio_trades(user_id,trade_status) WHERE voided_at IS NULL;
CREATE TRIGGER portfolio_trades_touch_updated_at
  BEFORE UPDATE ON public.portfolio_trades
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.trading_journal_entries (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  trade_id uuid NOT NULL,
  entry_date date NOT NULL,
  strategy text NULL,
  mental_state text NULL,
  thesis text NULL,
  notes text NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT trading_journal_strategy_length CHECK (
    strategy IS NULL OR pg_catalog.length(pg_catalog.btrim(strategy)) BETWEEN 1 AND 120
  ),
  CONSTRAINT trading_journal_mental_state_length CHECK (
    mental_state IS NULL OR pg_catalog.length(pg_catalog.btrim(mental_state)) BETWEEN 1 AND 120
  ),
  CONSTRAINT trading_journal_thesis_length CHECK (thesis IS NULL OR pg_catalog.length(thesis)<=2000),
  CONSTRAINT trading_journal_notes_length CHECK (notes IS NULL OR pg_catalog.length(notes)<=4000),
  CONSTRAINT trading_journal_content_required CHECK (
    strategy IS NOT NULL OR mental_state IS NOT NULL OR thesis IS NOT NULL OR notes IS NOT NULL
  ),
  CONSTRAINT trading_journal_owner_id_uq UNIQUE (user_id,id),
  CONSTRAINT trading_journal_one_per_trade_uq UNIQUE (user_id,trade_id),
  CONSTRAINT trading_journal_trade_fk FOREIGN KEY (user_id,trade_id)
    REFERENCES public.portfolio_trades(user_id,id)
    ON DELETE NO ACTION DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX trading_journal_user_date_idx
  ON public.trading_journal_entries(user_id,entry_date DESC,id DESC);
CREATE TRIGGER trading_journal_touch_updated_at
  BEFORE UPDATE ON public.trading_journal_entries
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
