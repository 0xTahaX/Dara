-- Immutable ledger events; only the void RPC may change status/void metadata.
CREATE TABLE public.transactions (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('income','expense','transfer')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','void')),
  transaction_date date NOT NULL,
  amount_minor numeric NOT NULL,
  currency_code text NOT NULL CHECK (currency_code IN ('IRT','USD','EUR','AED','USDT','BTC','ETH')),
  description text NULL CHECK (description IS NULL OR pg_catalog.length(description) <= 1000),
  account_id uuid NULL,
  category_id uuid NULL,
  from_account_id uuid NULL,
  to_account_id uuid NULL,
  idempotency_key text NOT NULL CHECK (pg_catalog.length(pg_catalog.btrim(idempotency_key)) BETWEEN 1 AND 200),
  voided_at timestamptz NULL,
  void_reason text NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT transactions_amount_integer_positive CHECK (
    amount_minor = pg_catalog.trunc(amount_minor)
    AND amount_minor > 0
    AND amount_minor < 1e38::numeric
  ),
  CONSTRAINT transactions_type_shape CHECK (
    (type IN ('income','expense') AND account_id IS NOT NULL
      AND category_id IS NOT NULL AND from_account_id IS NULL AND to_account_id IS NULL)
    OR
    (type = 'transfer' AND account_id IS NULL AND category_id IS NULL
      AND from_account_id IS NOT NULL AND to_account_id IS NOT NULL
      AND from_account_id <> to_account_id)
  ),
  CONSTRAINT transactions_void_shape CHECK (
    (status = 'active' AND voided_at IS NULL AND void_reason IS NULL)
    OR
    (status = 'void' AND voided_at IS NOT NULL
      AND void_reason IS NOT NULL AND pg_catalog.length(pg_catalog.btrim(void_reason)) BETWEEN 1 AND 500)
  ),
  CONSTRAINT transactions_owner_id_uq UNIQUE (user_id,id),
  CONSTRAINT transactions_owner_idempotency_uq UNIQUE (user_id,idempotency_key),
  CONSTRAINT transactions_account_fk FOREIGN KEY (user_id,account_id,currency_code)
    REFERENCES public.accounts(user_id,id,currency_code)
    ON DELETE NO ACTION DEFERRABLE INITIALLY DEFERRED,
  CONSTRAINT transactions_from_account_fk FOREIGN KEY (user_id,from_account_id,currency_code)
    REFERENCES public.accounts(user_id,id,currency_code)
    ON DELETE NO ACTION DEFERRABLE INITIALLY DEFERRED,
  CONSTRAINT transactions_to_account_fk FOREIGN KEY (user_id,to_account_id,currency_code)
    REFERENCES public.accounts(user_id,id,currency_code)
    ON DELETE NO ACTION DEFERRABLE INITIALLY DEFERRED,
  CONSTRAINT transactions_category_type_fk FOREIGN KEY (user_id,category_id,type)
    REFERENCES public.categories(user_id,id,category_type)
    ON DELETE NO ACTION DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX transactions_user_date_idx
  ON public.transactions(user_id,transaction_date DESC,id DESC);
CREATE INDEX transactions_user_account_date_idx
  ON public.transactions(user_id,account_id,transaction_date DESC);
CREATE INDEX transactions_user_category_date_idx
  ON public.transactions(user_id,category_id,transaction_date DESC);
CREATE INDEX transactions_active_user_date_idx
  ON public.transactions(user_id,transaction_date DESC) WHERE status = 'active';
CREATE TRIGGER transactions_touch_updated_at
  BEFORE UPDATE ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.guard_transaction_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    -- Auth-user deletion may cascade the complete user's data; direct history deletion is blocked.
    IF pg_catalog.pg_trigger_depth() > 1 THEN RETURN OLD; END IF;
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'FINANCIAL_DELETE_FORBIDDEN';
  END IF;
  IF OLD.status = 'void' THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'ALREADY_VOID';
  END IF;
  IF ROW(NEW.id,NEW.user_id,NEW.type,NEW.transaction_date,NEW.amount_minor,
         NEW.currency_code,NEW.description,NEW.account_id,NEW.category_id,
         NEW.from_account_id,NEW.to_account_id,NEW.idempotency_key,NEW.created_at)
     IS DISTINCT FROM
     ROW(OLD.id,OLD.user_id,OLD.type,OLD.transaction_date,OLD.amount_minor,
         OLD.currency_code,OLD.description,OLD.account_id,OLD.category_id,
         OLD.from_account_id,OLD.to_account_id,OLD.idempotency_key,OLD.created_at) THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'IMMUTABLE_TRANSACTION';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status
     AND NOT (OLD.status = 'active' AND NEW.status = 'void') THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'INVALID_STATUS_TRANSITION';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER transactions_guard_mutation
  BEFORE UPDATE OR DELETE ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION public.guard_transaction_mutation();
REVOKE ALL ON FUNCTION public.guard_transaction_mutation() FROM PUBLIC, anon, authenticated;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.transactions FROM PUBLIC, anon, authenticated;
