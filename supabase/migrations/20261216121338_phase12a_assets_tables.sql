-- Manual-value assets and append-preserving valuation history; cash stays in accounts.
CREATE TABLE public.assets (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  category text NOT NULL,
  quantity numeric NULL,
  unit text NULL,
  currency_code text NOT NULL DEFAULT 'IRT',
  cost_basis_amount_minor numeric NOT NULL,
  opened_on date NULL,
  note text NULL,
  archived_at timestamptz NULL,
  archive_reason text NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT assets_name_shape CHECK (
    pg_catalog.length(pg_catalog.btrim(name)) BETWEEN 1 AND 120
  ),
  -- CASH is intentionally absent: cash is derived from account balances.
  CONSTRAINT assets_category_check CHECK (
    category IN ('crypto','investment','gold_fx','other')
  ),
  CONSTRAINT assets_quantity_shape CHECK (
    quantity IS NULL OR (
      quantity >= 0 AND quantity < 1e38::numeric AND pg_catalog.scale(quantity) <= 18
    )
  ),
  CONSTRAINT assets_unit_shape CHECK (
    unit IS NULL OR pg_catalog.length(pg_catalog.btrim(unit)) BETWEEN 1 AND 40
  ),
  CONSTRAINT assets_currency_supported CHECK (
    currency_code IN ('IRT','USD','EUR','AED','USDT','BTC','ETH')
  ),
  CONSTRAINT assets_currency_irt_only CHECK (currency_code='IRT'),
  CONSTRAINT assets_cost_basis_integer_nonnegative CHECK (
    cost_basis_amount_minor=pg_catalog.trunc(cost_basis_amount_minor)
    AND cost_basis_amount_minor >= 0 AND cost_basis_amount_minor < 1e38::numeric
  ),
  CONSTRAINT assets_note_length CHECK (note IS NULL OR pg_catalog.length(note)<=2000),
  CONSTRAINT assets_archive_shape CHECK (
    (archived_at IS NULL AND archive_reason IS NULL)
    OR (archived_at IS NOT NULL AND (archive_reason IS NULL OR
      pg_catalog.length(pg_catalog.btrim(archive_reason)) BETWEEN 1 AND 500))
  ),
  CONSTRAINT assets_owner_id_uq UNIQUE (user_id,id),
  CONSTRAINT assets_owner_id_currency_uq UNIQUE (user_id,id,currency_code)
);
CREATE INDEX assets_user_category_created_idx
  ON public.assets(user_id,category,created_at DESC,id DESC);
CREATE INDEX assets_user_active_created_idx
  ON public.assets(user_id,created_at DESC,id DESC) WHERE archived_at IS NULL;
CREATE TRIGGER assets_touch_updated_at
  BEFORE UPDATE ON public.assets
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.asset_valuations (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  asset_id uuid NOT NULL,
  currency_code text NOT NULL DEFAULT 'IRT',
  value_amount_minor numeric NOT NULL,
  valued_on date NOT NULL,
  note text NULL,
  status text NOT NULL DEFAULT 'active',
  voided_at timestamptz NULL,
  void_reason text NULL,
  idempotency_key text NOT NULL,
  -- Sequence provides an exact tie-break for valuations created in the same transaction.
  creation_order bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT asset_valuations_currency_supported CHECK (
    currency_code IN ('IRT','USD','EUR','AED','USDT','BTC','ETH')
  ),
  CONSTRAINT asset_valuations_currency_irt_only CHECK (currency_code='IRT'),
  CONSTRAINT asset_valuations_value_integer_nonnegative CHECK (
    value_amount_minor=pg_catalog.trunc(value_amount_minor)
    AND value_amount_minor >= 0 AND value_amount_minor < 1e38::numeric
  ),
  CONSTRAINT asset_valuations_note_length CHECK (note IS NULL OR pg_catalog.length(note)<=2000),
  CONSTRAINT asset_valuations_status_check CHECK (status IN ('active','void')),
  CONSTRAINT asset_valuations_void_shape CHECK (
    (status='active' AND voided_at IS NULL AND void_reason IS NULL)
    OR (status='void' AND voided_at IS NOT NULL AND (void_reason IS NULL OR
      pg_catalog.length(pg_catalog.btrim(void_reason)) BETWEEN 1 AND 500))
  ),
  CONSTRAINT asset_valuations_idempotency_key_shape CHECK (
    pg_catalog.length(pg_catalog.btrim(idempotency_key)) BETWEEN 1 AND 180
  ),
  CONSTRAINT asset_valuations_owner_id_uq UNIQUE (user_id,id),
  CONSTRAINT asset_valuations_owner_idempotency_uq UNIQUE (user_id,idempotency_key),
  CONSTRAINT asset_valuations_asset_currency_fk FOREIGN KEY (user_id,asset_id,currency_code)
    REFERENCES public.assets(user_id,id,currency_code)
    ON DELETE NO ACTION DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX asset_valuations_user_asset_date_order_idx
  ON public.asset_valuations(user_id,asset_id,valued_on DESC,creation_order DESC);
CREATE INDEX asset_valuations_active_asset_date_order_idx
  ON public.asset_valuations(user_id,asset_id,valued_on DESC,creation_order DESC)
  WHERE status='active';
