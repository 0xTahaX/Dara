-- Owner-scoped savings goals and standalone contribution history.
CREATE TABLE public.goals (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (pg_catalog.length(pg_catalog.btrim(title)) BETWEEN 1 AND 120),
  target_amount_minor numeric NOT NULL,
  currency_code text NOT NULL DEFAULT 'IRT',
  start_date date NOT NULL,
  due_date date NULL,
  priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('high','medium','low')),
  note text NULL CHECK (note IS NULL OR pg_catalog.length(note) <= 2000),
  archived_at timestamptz NULL,
  archive_reason text NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT goals_target_integer_positive CHECK (
    target_amount_minor = pg_catalog.trunc(target_amount_minor)
    AND target_amount_minor > 0 AND target_amount_minor < 1e38::numeric
  ),
  CONSTRAINT goals_currency_supported CHECK (currency_code IN ('IRT','USD','EUR','AED','USDT','BTC','ETH')),
  CONSTRAINT goals_currency_irt_only CHECK (currency_code = 'IRT'),
  CONSTRAINT goals_due_after_start CHECK (due_date IS NULL OR due_date > start_date),
  CONSTRAINT goals_archive_shape CHECK (
    (archived_at IS NULL AND archive_reason IS NULL)
    OR (archived_at IS NOT NULL AND (archive_reason IS NULL OR
      pg_catalog.length(pg_catalog.btrim(archive_reason)) BETWEEN 1 AND 500))
  ),
  CONSTRAINT goals_owner_id_uq UNIQUE (user_id,id),
  CONSTRAINT goals_owner_id_currency_uq UNIQUE (user_id,id,currency_code)
);
CREATE INDEX goals_user_created_idx ON public.goals(user_id,created_at DESC,id);
CREATE INDEX goals_user_active_idx ON public.goals(user_id,due_date,id) WHERE archived_at IS NULL;
CREATE TRIGGER goals_touch_updated_at
  BEFORE UPDATE ON public.goals
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.goal_contributions (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  goal_id uuid NOT NULL,
  amount_minor numeric NOT NULL,
  currency_code text NOT NULL DEFAULT 'IRT',
  contributed_on date NOT NULL,
  note text NULL CHECK (note IS NULL OR pg_catalog.length(note) <= 2000),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','void')),
  voided_at timestamptz NULL,
  void_reason text NULL,
  idempotency_key text NOT NULL CHECK (pg_catalog.length(pg_catalog.btrim(idempotency_key)) BETWEEN 1 AND 180),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT goal_contributions_amount_integer_positive CHECK (
    amount_minor = pg_catalog.trunc(amount_minor)
    AND amount_minor > 0 AND amount_minor < 1e38::numeric
  ),
  CONSTRAINT goal_contributions_currency_supported CHECK (currency_code IN ('IRT','USD','EUR','AED','USDT','BTC','ETH')),
  CONSTRAINT goal_contributions_currency_irt_only CHECK (currency_code = 'IRT'),
  CONSTRAINT goal_contributions_void_shape CHECK (
    (status = 'active' AND voided_at IS NULL AND void_reason IS NULL)
    OR (status = 'void' AND voided_at IS NOT NULL AND
      (void_reason IS NULL OR pg_catalog.length(pg_catalog.btrim(void_reason)) BETWEEN 1 AND 500))
  ),
  CONSTRAINT goal_contributions_owner_id_uq UNIQUE (user_id,id),
  CONSTRAINT goal_contributions_owner_key_uq UNIQUE (user_id,idempotency_key),
  CONSTRAINT goal_contributions_goal_currency_fk FOREIGN KEY (user_id,goal_id,currency_code)
    REFERENCES public.goals(user_id,id,currency_code)
    ON DELETE NO ACTION DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX goal_contributions_user_goal_date_idx
  ON public.goal_contributions(user_id,goal_id,contributed_on,created_at,id);
CREATE INDEX goal_contributions_active_user_goal_date_idx
  ON public.goal_contributions(user_id,goal_id,contributed_on)
  WHERE status = 'active';

-- Keep contribution history immutable except for the one-way active-to-void transition.
CREATE OR REPLACE FUNCTION public.guard_goal_contribution_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF pg_catalog.pg_trigger_depth() > 1 THEN RETURN OLD; END IF;
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='FINANCIAL_DELETE_FORBIDDEN';
  END IF;
  IF OLD.status = 'void' THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='ALREADY_VOID';
  END IF;
  IF ROW(NEW.id,NEW.user_id,NEW.goal_id,NEW.amount_minor,NEW.currency_code,
         NEW.contributed_on,NEW.note,NEW.idempotency_key,NEW.created_at)
     IS DISTINCT FROM
     ROW(OLD.id,OLD.user_id,OLD.goal_id,OLD.amount_minor,OLD.currency_code,
         OLD.contributed_on,OLD.note,OLD.idempotency_key,OLD.created_at) THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='IMMUTABLE_GOAL_CONTRIBUTION';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status
     AND NOT (OLD.status='active' AND NEW.status='void') THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_STATUS_TRANSITION';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER goal_contributions_guard_mutation
  BEFORE UPDATE OR DELETE ON public.goal_contributions
  FOR EACH ROW EXECUTE FUNCTION public.guard_goal_contribution_mutation();

CREATE OR REPLACE FUNCTION public.guard_goal_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF pg_catalog.pg_trigger_depth() > 1 THEN RETURN OLD; END IF;
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='FINANCIAL_DELETE_FORBIDDEN';
  END IF;
  IF ROW(NEW.id,NEW.user_id,NEW.currency_code,NEW.start_date,NEW.created_at)
     IS DISTINCT FROM ROW(OLD.id,OLD.user_id,OLD.currency_code,OLD.start_date,OLD.created_at) THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='IMMUTABLE_GOAL_FIELDS';
  END IF;
  IF OLD.archived_at IS NOT NULL AND ROW(NEW.title,NEW.target_amount_minor,NEW.due_date,
      NEW.priority,NEW.note,NEW.archived_at,NEW.archive_reason)
     IS DISTINCT FROM ROW(OLD.title,OLD.target_amount_minor,NEW.due_date,
      OLD.priority,OLD.note,OLD.archived_at,OLD.archive_reason) THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='GOAL_ARCHIVED';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER goals_guard_mutation
  BEFORE UPDATE OR DELETE ON public.goals
  FOR EACH ROW EXECUTE FUNCTION public.guard_goal_mutation();

ALTER TABLE public.goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.goals FORCE ROW LEVEL SECURITY;
ALTER TABLE public.goal_contributions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.goal_contributions FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.goals,public.goal_contributions FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.guard_goal_contribution_mutation() FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.guard_goal_mutation() FROM PUBLIC,anon,authenticated,service_role;
