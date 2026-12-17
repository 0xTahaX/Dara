-- Owner-scoped personal notes, in-app due notifications, and reminder preferences.
CREATE TABLE public.notes (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  content text NOT NULL,
  transaction_id uuid NULL,
  account_id uuid NULL,
  goal_id uuid NULL,
  installment_id uuid NULL,
  debt_id uuid NULL,
  asset_id uuid NULL,
  portfolio_trade_id uuid NULL,
  is_pinned boolean NOT NULL DEFAULT false,
  archived_at timestamptz NULL,
  idempotency_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT notes_title_shape CHECK (
    pg_catalog.length(pg_catalog.btrim(title)) BETWEEN 1 AND 120
  ),
  CONSTRAINT notes_content_shape CHECK (
    pg_catalog.length(pg_catalog.btrim(content)) BETWEEN 1 AND 10000
  ),
  CONSTRAINT notes_one_optional_target CHECK (
    (transaction_id IS NOT NULL)::integer + (account_id IS NOT NULL)::integer
    + (goal_id IS NOT NULL)::integer + (installment_id IS NOT NULL)::integer
    + (debt_id IS NOT NULL)::integer + (asset_id IS NOT NULL)::integer
    + (portfolio_trade_id IS NOT NULL)::integer <= 1
  ),
  CONSTRAINT notes_idempotency_shape CHECK (
    pg_catalog.length(pg_catalog.btrim(idempotency_key)) BETWEEN 1 AND 180
  ),
  CONSTRAINT notes_owner_id_uq UNIQUE (user_id,id),
  CONSTRAINT notes_owner_idempotency_uq UNIQUE (user_id,idempotency_key),
  CONSTRAINT notes_transaction_owner_fk FOREIGN KEY (user_id,transaction_id)
    REFERENCES public.transactions(user_id,id) ON DELETE NO ACTION DEFERRABLE INITIALLY DEFERRED,
  CONSTRAINT notes_account_owner_fk FOREIGN KEY (user_id,account_id)
    REFERENCES public.accounts(user_id,id) ON DELETE NO ACTION DEFERRABLE INITIALLY DEFERRED,
  CONSTRAINT notes_goal_owner_fk FOREIGN KEY (user_id,goal_id)
    REFERENCES public.goals(user_id,id) ON DELETE NO ACTION DEFERRABLE INITIALLY DEFERRED,
  CONSTRAINT notes_installment_owner_fk FOREIGN KEY (user_id,installment_id)
    REFERENCES public.installments(user_id,id) ON DELETE NO ACTION DEFERRABLE INITIALLY DEFERRED,
  CONSTRAINT notes_debt_owner_fk FOREIGN KEY (user_id,debt_id)
    REFERENCES public.debts(user_id,id) ON DELETE NO ACTION DEFERRABLE INITIALLY DEFERRED,
  CONSTRAINT notes_asset_owner_fk FOREIGN KEY (user_id,asset_id)
    REFERENCES public.assets(user_id,id) ON DELETE NO ACTION DEFERRABLE INITIALLY DEFERRED,
  CONSTRAINT notes_portfolio_trade_owner_fk FOREIGN KEY (user_id,portfolio_trade_id)
    REFERENCES public.portfolio_trades(user_id,id) ON DELETE NO ACTION DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX notes_user_updated_idx ON public.notes(user_id,updated_at DESC,id DESC);
CREATE INDEX notes_user_pinned_idx ON public.notes(user_id,updated_at DESC,id DESC)
  WHERE is_pinned AND archived_at IS NULL;
CREATE INDEX notes_user_active_idx ON public.notes(user_id,created_at DESC,id DESC)
  WHERE archived_at IS NULL;
CREATE TRIGGER notes_touch_updated_at
  BEFORE UPDATE ON public.notes FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.user_notification_preferences (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  installment_reminder_days integer NOT NULL DEFAULT 3,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT user_notification_preferences_days_check CHECK (
    installment_reminder_days BETWEEN 0 AND 30
  )
);
CREATE TRIGGER user_notification_preferences_touch_updated_at
  BEFORE UPDATE ON public.user_notification_preferences
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  notification_type text NOT NULL CHECK (
    notification_type IN ('debt_due','installment_due')
  ),
  debt_id uuid NULL,
  installment_id uuid NULL,
  due_date date NOT NULL,
  event_key text NOT NULL CHECK (
    pg_catalog.length(pg_catalog.btrim(event_key)) BETWEEN 1 AND 180
  ),
  title text NOT NULL CHECK (
    pg_catalog.length(pg_catalog.btrim(title)) BETWEEN 1 AND 160
  ),
  body text NOT NULL CHECK (
    pg_catalog.length(pg_catalog.btrim(body)) BETWEEN 1 AND 500
  ),
  read_at timestamptz NULL,
  dismissed_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT notifications_exact_source CHECK (
    (notification_type='debt_due' AND debt_id IS NOT NULL AND installment_id IS NULL)
    OR (notification_type='installment_due' AND installment_id IS NOT NULL AND debt_id IS NULL)
  ),
  CONSTRAINT notifications_owner_event_uq UNIQUE (user_id,event_key),
  CONSTRAINT notifications_owner_id_uq UNIQUE (user_id,id),
  CONSTRAINT notifications_debt_owner_fk FOREIGN KEY (user_id,debt_id)
    REFERENCES public.debts(user_id,id) ON DELETE NO ACTION DEFERRABLE INITIALLY DEFERRED,
  CONSTRAINT notifications_installment_owner_fk FOREIGN KEY (user_id,installment_id)
    REFERENCES public.installments(user_id,id) ON DELETE NO ACTION DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX notifications_user_inbox_idx
  ON public.notifications(user_id,created_at DESC,id DESC)
  WHERE dismissed_at IS NULL;
CREATE INDEX notifications_user_unread_idx
  ON public.notifications(user_id,created_at DESC,id DESC)
  WHERE read_at IS NULL AND dismissed_at IS NULL;
CREATE INDEX notifications_debt_source_idx
  ON public.notifications(user_id,debt_id,due_date)
  WHERE debt_id IS NOT NULL;
CREATE INDEX notifications_installment_source_idx
  ON public.notifications(user_id,installment_id,due_date)
  WHERE installment_id IS NOT NULL;
