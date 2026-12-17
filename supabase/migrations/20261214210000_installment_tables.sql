-- Normalized, owner-scoped installment purchase plans and immutable payment history.
CREATE TABLE public.installment_plans (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (pg_catalog.length(pg_catalog.btrim(title)) BETWEEN 1 AND 120),
  store text NOT NULL CHECK (pg_catalog.length(pg_catalog.btrim(store)) BETWEEN 1 AND 120),
  note text NULL CHECK (note IS NULL OR pg_catalog.length(note) <= 2000),
  currency_code text NOT NULL DEFAULT 'IRT' CHECK (currency_code = 'IRT'),
  total_amount_minor numeric NOT NULL,
  prepayment_amount_minor numeric NOT NULL DEFAULT 0,
  installment_count integer NOT NULL CHECK (installment_count >= 1),
  interval_months integer NOT NULL CHECK (interval_months >= 1),
  first_due_date date NOT NULL,
  idempotency_key text NOT NULL CHECK (pg_catalog.length(pg_catalog.btrim(idempotency_key)) BETWEEN 1 AND 180),
  cancelled_at timestamptz NULL,
  cancel_reason text NULL CHECK (cancel_reason IS NULL OR pg_catalog.length(pg_catalog.btrim(cancel_reason)) BETWEEN 1 AND 500),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT installment_plans_total_integer_positive CHECK (
    total_amount_minor = pg_catalog.trunc(total_amount_minor)
    AND total_amount_minor > 0 AND total_amount_minor < 1e38::numeric
  ),
  CONSTRAINT installment_plans_prepayment_integer_range CHECK (
    prepayment_amount_minor = pg_catalog.trunc(prepayment_amount_minor)
    AND prepayment_amount_minor >= 0
    AND prepayment_amount_minor < total_amount_minor
    AND prepayment_amount_minor < 1e38::numeric
  ),
  CONSTRAINT installment_plans_cancel_shape CHECK (
    (cancelled_at IS NULL AND cancel_reason IS NULL)
    OR (cancelled_at IS NOT NULL AND cancel_reason IS NOT NULL)
  ),
  CONSTRAINT installment_plans_owner_id_uq UNIQUE (user_id,id),
  CONSTRAINT installment_plans_owner_id_currency_uq UNIQUE (user_id,id,currency_code),
  CONSTRAINT installment_plans_owner_idempotency_uq UNIQUE (user_id,idempotency_key)
);
CREATE INDEX installment_plans_user_first_due_idx
  ON public.installment_plans(user_id,first_due_date);
CREATE INDEX installment_plans_active_user_idx
  ON public.installment_plans(user_id,first_due_date) WHERE cancelled_at IS NULL;

CREATE TABLE public.installments (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL,
  sequence_no integer NOT NULL CHECK (sequence_no >= 1),
  due_date date NOT NULL,
  amount_minor numeric NOT NULL,
  currency_code text NOT NULL DEFAULT 'IRT' CHECK (currency_code = 'IRT'),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT installments_amount_integer_positive CHECK (
    amount_minor = pg_catalog.trunc(amount_minor)
    AND amount_minor > 0 AND amount_minor < 1e38::numeric
  ),
  CONSTRAINT installments_owner_id_uq UNIQUE (user_id,id),
  CONSTRAINT installments_owner_id_plan_currency_uq UNIQUE (user_id,id,plan_id,currency_code),
  CONSTRAINT installments_plan_sequence_uq UNIQUE (user_id,plan_id,sequence_no),
  CONSTRAINT installments_plan_fk FOREIGN KEY (user_id,plan_id,currency_code)
    REFERENCES public.installment_plans(user_id,id,currency_code)
    ON DELETE NO ACTION DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX installments_user_due_idx ON public.installments(user_id,due_date,plan_id);

CREATE TABLE public.installment_payments (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL,
  installment_id uuid NULL,
  kind text NOT NULL CHECK (kind IN ('prepayment','installment')),
  paid_on date NOT NULL,
  amount_minor numeric NOT NULL,
  currency_code text NOT NULL DEFAULT 'IRT' CHECK (currency_code = 'IRT'),
  account_id uuid NOT NULL,
  transaction_id uuid NOT NULL UNIQUE,
  idempotency_key text NOT NULL CHECK (pg_catalog.length(pg_catalog.btrim(idempotency_key)) BETWEEN 1 AND 200),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','void')),
  voided_at timestamptz NULL,
  void_reason text NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT installment_payments_amount_integer_positive CHECK (
    amount_minor = pg_catalog.trunc(amount_minor)
    AND amount_minor > 0 AND amount_minor < 1e38::numeric
  ),
  CONSTRAINT installment_payments_kind_shape CHECK (
    (kind = 'prepayment' AND installment_id IS NULL)
    OR (kind = 'installment' AND installment_id IS NOT NULL)
  ),
  CONSTRAINT installment_payments_void_shape CHECK (
    (status = 'active' AND voided_at IS NULL AND void_reason IS NULL)
    OR (status = 'void' AND voided_at IS NOT NULL
      AND void_reason IS NOT NULL
      AND pg_catalog.length(pg_catalog.btrim(void_reason)) BETWEEN 1 AND 500)
  ),
  CONSTRAINT installment_payments_owner_id_uq UNIQUE (user_id,id),
  CONSTRAINT installment_payments_user_key_uq UNIQUE (user_id,idempotency_key),
  CONSTRAINT installment_payments_plan_fk FOREIGN KEY (user_id,plan_id,currency_code)
    REFERENCES public.installment_plans(user_id,id,currency_code)
    ON DELETE NO ACTION DEFERRABLE INITIALLY DEFERRED,
  CONSTRAINT installment_payments_installment_fk FOREIGN KEY (user_id,installment_id,plan_id,currency_code)
    REFERENCES public.installments(user_id,id,plan_id,currency_code)
    ON DELETE NO ACTION DEFERRABLE INITIALLY DEFERRED,
  CONSTRAINT installment_payments_account_fk FOREIGN KEY (user_id,account_id,currency_code)
    REFERENCES public.accounts(user_id,id,currency_code)
    ON DELETE NO ACTION DEFERRABLE INITIALLY DEFERRED,
  CONSTRAINT installment_payments_transaction_fk FOREIGN KEY (user_id,transaction_id)
    REFERENCES public.transactions(user_id,id)
    ON DELETE NO ACTION DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX installment_payments_user_plan_date_idx
  ON public.installment_payments(user_id,plan_id,paid_on,id);
CREATE INDEX installment_payments_user_installment_date_idx
  ON public.installment_payments(user_id,installment_id,paid_on,id)
  WHERE installment_id IS NOT NULL;
CREATE UNIQUE INDEX installment_payments_one_prepayment_uq
  ON public.installment_payments(user_id,plan_id)
  WHERE kind = 'prepayment';

-- Default-deny at the table boundary until the separate read-policy migration.
ALTER TABLE public.installment_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.installment_plans FORCE ROW LEVEL SECURITY;
ALTER TABLE public.installments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.installments FORCE ROW LEVEL SECURITY;
ALTER TABLE public.installment_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.installment_payments FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.installment_plans,public.installments,public.installment_payments
  FROM PUBLIC, anon, authenticated, service_role;
