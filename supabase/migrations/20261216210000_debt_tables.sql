-- Phase 11-A: owner-scoped debt principal, charges, and payment history.
CREATE TABLE public.debts (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  direction text NOT NULL CHECK (direction IN ('i_owe','owed_to_me')),
  counterparty text NOT NULL CHECK (pg_catalog.length(pg_catalog.btrim(counterparty)) BETWEEN 1 AND 200),
  principal_amount_minor numeric NOT NULL,
  currency_code text NOT NULL DEFAULT 'IRT' CHECK (currency_code='IRT'),
  due_date date NULL,
  reminder_days integer NULL CHECK (reminder_days IS NULL OR reminder_days BETWEEN 0 AND 365),
  note text NULL CHECK (note IS NULL OR pg_catalog.length(note)<=2000),
  rate_basis_points integer NULL CHECK (rate_basis_points IS NULL OR rate_basis_points BETWEEN 0 AND 1000000),
  archived_at timestamptz NULL,
  archive_reason text NULL CHECK (archive_reason IS NULL OR pg_catalog.length(pg_catalog.btrim(archive_reason)) BETWEEN 1 AND 500),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT debts_principal_integer_positive CHECK (
    principal_amount_minor=pg_catalog.trunc(principal_amount_minor)
    AND principal_amount_minor>0 AND principal_amount_minor<1e38::numeric),
  CONSTRAINT debts_archive_shape CHECK ((archived_at IS NULL AND archive_reason IS NULL)
    OR (archived_at IS NOT NULL AND archive_reason IS NOT NULL)),
  CONSTRAINT debts_owner_id_uq UNIQUE(user_id,id),
  CONSTRAINT debts_owner_id_currency_uq UNIQUE(user_id,id,currency_code)
);
CREATE INDEX debts_user_due_idx ON public.debts(user_id,due_date,id);
CREATE INDEX debts_user_direction_due_idx ON public.debts(user_id,direction,due_date,id);

CREATE TABLE public.debt_charges (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  debt_id uuid NOT NULL,
  charge_type text NOT NULL CHECK (charge_type IN ('interest','fee','adjustment')),
  amount_minor numeric NOT NULL,
  charged_on date NOT NULL,
  note text NULL CHECK (note IS NULL OR pg_catalog.length(note)<=2000),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','void')),
  voided_at timestamptz NULL,
  void_reason text NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT debt_charges_amount_integer_positive CHECK (
    amount_minor=pg_catalog.trunc(amount_minor) AND amount_minor>0 AND amount_minor<1e38::numeric),
  CONSTRAINT debt_charges_void_shape CHECK (
    (status='active' AND voided_at IS NULL AND void_reason IS NULL)
    OR (status='void' AND voided_at IS NOT NULL AND void_reason IS NOT NULL
      AND pg_catalog.length(pg_catalog.btrim(void_reason)) BETWEEN 1 AND 500)),
  CONSTRAINT debt_charges_owner_id_uq UNIQUE(user_id,id),
  CONSTRAINT debt_charges_debt_fk FOREIGN KEY(user_id,debt_id)
    REFERENCES public.debts(user_id,id) ON DELETE NO ACTION DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX debt_charges_user_debt_date_idx ON public.debt_charges(user_id,debt_id,charged_on,id);

CREATE TABLE public.debt_payments (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  debt_id uuid NOT NULL,
  paid_on date NOT NULL,
  amount_minor numeric NOT NULL,
  currency_code text NOT NULL DEFAULT 'IRT' CHECK (currency_code='IRT'),
  account_id uuid NOT NULL,
  transaction_id uuid NOT NULL UNIQUE,
  idempotency_key text NOT NULL CHECK (pg_catalog.length(pg_catalog.btrim(idempotency_key)) BETWEEN 1 AND 200),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','void')),
  voided_at timestamptz NULL,
  void_reason text NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT debt_payments_amount_integer_positive CHECK (
    amount_minor=pg_catalog.trunc(amount_minor) AND amount_minor>0 AND amount_minor<1e38::numeric),
  CONSTRAINT debt_payments_void_shape CHECK (
    (status='active' AND voided_at IS NULL AND void_reason IS NULL)
    OR (status='void' AND voided_at IS NOT NULL AND void_reason IS NOT NULL
      AND pg_catalog.length(pg_catalog.btrim(void_reason)) BETWEEN 1 AND 500)),
  CONSTRAINT debt_payments_owner_id_uq UNIQUE(user_id,id),
  CONSTRAINT debt_payments_user_key_uq UNIQUE(user_id,idempotency_key),
  CONSTRAINT debt_payments_debt_fk FOREIGN KEY(user_id,debt_id,currency_code)
    REFERENCES public.debts(user_id,id,currency_code) ON DELETE NO ACTION DEFERRABLE INITIALLY DEFERRED,
  CONSTRAINT debt_payments_account_fk FOREIGN KEY(user_id,account_id,currency_code)
    REFERENCES public.accounts(user_id,id,currency_code) ON DELETE NO ACTION DEFERRABLE INITIALLY DEFERRED,
  CONSTRAINT debt_payments_transaction_fk FOREIGN KEY(user_id,transaction_id)
    REFERENCES public.transactions(user_id,id) ON DELETE NO ACTION DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX debt_payments_user_debt_date_idx ON public.debt_payments(user_id,debt_id,paid_on,id);

CREATE TRIGGER debts_touch_updated_at BEFORE UPDATE ON public.debts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
ALTER TABLE public.debts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.debts FORCE ROW LEVEL SECURITY;
ALTER TABLE public.debt_charges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.debt_charges FORCE ROW LEVEL SECURITY;
ALTER TABLE public.debt_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.debt_payments FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.debts,public.debt_charges,public.debt_payments FROM PUBLIC,anon,authenticated,service_role;
