-- Opening balances are non-negative integer minor units; later balances are derived.
CREATE TABLE public.accounts (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (pg_catalog.length(pg_catalog.btrim(name)) BETWEEN 1 AND 120),
  account_type text NOT NULL CHECK (account_type IN ('cash','wallet','bank')),
  institution text NULL CHECK (institution IS NULL OR pg_catalog.length(institution) <= 120),
  opening_balance_minor numeric NOT NULL,
  currency_code text NOT NULL CHECK (currency_code IN ('IRT','USD','EUR','AED','USDT','BTC','ETH')),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT accounts_opening_balance_integer_nonnegative CHECK (
    opening_balance_minor = pg_catalog.trunc(opening_balance_minor)
    AND opening_balance_minor >= 0
    AND opening_balance_minor < 1e38::numeric
  ),
  CONSTRAINT accounts_owner_id_uq UNIQUE (user_id,id),
  CONSTRAINT accounts_owner_id_currency_uq UNIQUE (user_id,id,currency_code)
);
CREATE INDEX accounts_user_name_idx ON public.accounts(user_id,name);
CREATE INDEX accounts_user_currency_idx ON public.accounts(user_id,currency_code);
CREATE TRIGGER accounts_touch_updated_at
  BEFORE UPDATE ON public.accounts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
ALTER TABLE public.accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounts FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.accounts FROM PUBLIC, anon, authenticated;
