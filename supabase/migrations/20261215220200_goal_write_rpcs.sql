-- Goal writes are atomic, owner-scoped, and do not create ledger events.
CREATE OR REPLACE FUNCTION public.create_goal(
  p_title text,p_target_amount_minor text,p_currency_code text,p_start_date date,
  p_due_date date DEFAULT NULL,p_priority text DEFAULT 'medium',p_note text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid:=auth.uid();
  v_currency text;
  v_target numeric;
  v_goal_id uuid;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  IF p_title IS NULL OR pg_catalog.length(pg_catalog.btrim(p_title)) NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_TITLE';
  END IF;
  IF p_target_amount_minor IS NULL OR p_target_amount_minor !~ '^[0-9]+$' THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_AMOUNT';
  END IF;
  BEGIN v_target:=p_target_amount_minor::numeric;
  EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_AMOUNT'; END;
  IF v_target=0 THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='ZERO_AMOUNT'; END IF;
  IF v_target<0 OR v_target>=1e38::numeric THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_AMOUNT'; END IF;
  v_currency:=pg_catalog.upper(pg_catalog.btrim(COALESCE(p_currency_code,'')));
  IF v_currency NOT IN ('IRT','USD','EUR','AED','USDT','BTC','ETH') THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNKNOWN_CURRENCY';
  END IF;
  IF v_currency<>'IRT' THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='CURRENCY_UNSUPPORTED'; END IF;
  IF p_start_date IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_DATE'; END IF;
  IF p_due_date IS NOT NULL AND p_due_date<=p_start_date THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='DUE_DATE_BEFORE_START';
  END IF;
  IF p_priority IS NULL OR p_priority NOT IN ('high','medium','low') THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_PRIORITY'; END IF;
  IF p_note IS NOT NULL AND pg_catalog.length(p_note)>2000 THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_NOTE'; END IF;
  INSERT INTO public.goals(user_id,title,target_amount_minor,currency_code,start_date,due_date,priority,note)
    VALUES(v_user_id,pg_catalog.btrim(p_title),v_target,v_currency,p_start_date,p_due_date,p_priority,p_note)
    RETURNING id INTO v_goal_id;
  RETURN v_goal_id;
END;
$$;

-- A target may change to any positive integer; dates and currency stay fixed after creation.
CREATE OR REPLACE FUNCTION public.update_goal_details(
  p_goal_id uuid,p_title text,p_note text,p_priority text,p_due_date date,
  p_target_amount_minor text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid:=auth.uid();
  v_goal public.goals%ROWTYPE;
  v_target numeric;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  IF p_goal_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='GOAL_NOT_FOUND'; END IF;
  SELECT g.* INTO v_goal FROM public.goals AS g
    WHERE g.user_id=v_user_id AND g.id=p_goal_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='GOAL_NOT_FOUND'; END IF;
  IF v_goal.archived_at IS NOT NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='GOAL_ARCHIVED'; END IF;
  IF p_title IS NULL OR pg_catalog.length(pg_catalog.btrim(p_title)) NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_TITLE';
  END IF;
  IF p_priority IS NULL OR p_priority NOT IN ('high','medium','low') THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_PRIORITY'; END IF;
  IF p_note IS NOT NULL AND pg_catalog.length(p_note)>2000 THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_NOTE'; END IF;
  IF p_due_date IS NOT NULL AND p_due_date<=v_goal.start_date THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='DUE_DATE_BEFORE_START';
  END IF;
  v_target:=v_goal.target_amount_minor;
  IF p_target_amount_minor IS NOT NULL THEN
    IF p_target_amount_minor !~ '^[0-9]+$' THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_AMOUNT'; END IF;
    BEGIN v_target:=p_target_amount_minor::numeric;
    EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_AMOUNT'; END;
    IF v_target=0 THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='ZERO_AMOUNT'; END IF;
    IF v_target<0 OR v_target>=1e38::numeric THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_AMOUNT'; END IF;
  END IF;
  UPDATE public.goals SET title=pg_catalog.btrim(p_title),note=p_note,priority=p_priority,
    due_date=p_due_date,target_amount_minor=v_target
    WHERE user_id=v_user_id AND id=p_goal_id;
  RETURN p_goal_id;
END;
$$;

-- A request fingerprint plus a per-user advisory lock makes retries exactly-once.
CREATE OR REPLACE FUNCTION public.add_goal_contribution(
  p_goal_id uuid,p_amount_minor text,p_currency_code text,p_contributed_on date,
  p_note text,p_idempotency_key text
)
RETURNS TABLE(contribution_id uuid,idempotent boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid:=auth.uid();
  v_currency text;
  v_amount numeric;
  v_key text;
  v_goal public.goals%ROWTYPE;
  v_existing public.goal_contributions%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  IF p_goal_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='GOAL_NOT_FOUND'; END IF;
  IF p_amount_minor IS NULL OR p_amount_minor !~ '^[0-9]+$' THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_AMOUNT'; END IF;
  BEGIN v_amount:=p_amount_minor::numeric;
  EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_AMOUNT'; END;
  IF v_amount=0 THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='ZERO_AMOUNT'; END IF;
  IF v_amount<0 OR v_amount>=1e38::numeric THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_AMOUNT'; END IF;
  v_currency:=pg_catalog.upper(pg_catalog.btrim(COALESCE(p_currency_code,'')));
  IF v_currency NOT IN ('IRT','USD','EUR','AED','USDT','BTC','ETH') THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNKNOWN_CURRENCY';
  END IF;
  IF p_contributed_on IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_DATE'; END IF;
  IF p_note IS NOT NULL AND pg_catalog.length(p_note)>2000 THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_NOTE'; END IF;
  IF p_idempotency_key IS NULL OR pg_catalog.length(pg_catalog.btrim(p_idempotency_key)) NOT BETWEEN 1 AND 180 THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_IDEMPOTENCY_KEY';
  END IF;
  v_key:=pg_catalog.btrim(p_idempotency_key);
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user_id::text||':goal:'||v_key,0));
  SELECT c.* INTO v_existing FROM public.goal_contributions AS c
    WHERE c.user_id=v_user_id AND c.idempotency_key=v_key;
  IF FOUND THEN
    IF v_existing.goal_id IS DISTINCT FROM p_goal_id OR v_existing.amount_minor IS DISTINCT FROM v_amount
       OR v_existing.currency_code IS DISTINCT FROM v_currency OR v_existing.contributed_on IS DISTINCT FROM p_contributed_on
       OR v_existing.note IS DISTINCT FROM p_note THEN
      RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='IDEMPOTENCY_KEY_REUSED';
    END IF;
    RETURN QUERY SELECT v_existing.id,true;
    RETURN;
  END IF;
  SELECT g.* INTO v_goal FROM public.goals AS g
    WHERE g.user_id=v_user_id AND g.id=p_goal_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='GOAL_NOT_FOUND'; END IF;
  IF v_goal.archived_at IS NOT NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='GOAL_ARCHIVED'; END IF;
  IF v_currency<>v_goal.currency_code THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='CURRENCY_MISMATCH'; END IF;
  IF v_currency<>'IRT' THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='CURRENCY_UNSUPPORTED'; END IF;
  IF p_contributed_on<v_goal.start_date THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='CONTRIBUTION_BEFORE_START'; END IF;
  IF p_contributed_on>CURRENT_DATE+30 THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='FUTURE_CONTRIBUTION_DATE'; END IF;
  INSERT INTO public.goal_contributions(user_id,goal_id,amount_minor,currency_code,
    contributed_on,note,idempotency_key)
    VALUES(v_user_id,p_goal_id,v_amount,v_currency,p_contributed_on,p_note,v_key)
    RETURNING id INTO contribution_id;
  idempotent:=false;
  RETURN NEXT;
END;
$$;

-- Voiding preserves contribution history and never issues a ledger transaction.
CREATE OR REPLACE FUNCTION public.void_goal_contribution(
  p_contribution_id uuid,p_reason text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid:=auth.uid();
  v_contribution public.goal_contributions%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  IF p_contribution_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='CONTRIBUTION_NOT_FOUND'; END IF;
  IF p_reason IS NOT NULL AND pg_catalog.length(pg_catalog.btrim(p_reason)) NOT BETWEEN 1 AND 500 THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_VOID_REASON';
  END IF;
  SELECT c.* INTO v_contribution FROM public.goal_contributions AS c
    WHERE c.user_id=v_user_id AND c.id=p_contribution_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='CONTRIBUTION_NOT_FOUND'; END IF;
  IF v_contribution.status='void' THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='ALREADY_VOID'; END IF;
  UPDATE public.goal_contributions SET status='void',voided_at=pg_catalog.now(),
    void_reason=CASE WHEN p_reason IS NULL THEN NULL ELSE pg_catalog.btrim(p_reason) END
    WHERE user_id=v_user_id AND id=p_contribution_id;
  RETURN p_contribution_id;
END;
$$;

-- Archiving is the only goal removal operation; history remains readable.
CREATE OR REPLACE FUNCTION public.archive_goal(p_goal_id uuid,p_reason text DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid:=auth.uid();
  v_goal public.goals%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  IF p_goal_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='GOAL_NOT_FOUND'; END IF;
  IF p_reason IS NOT NULL AND pg_catalog.length(pg_catalog.btrim(p_reason)) NOT BETWEEN 1 AND 500 THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_ARCHIVE_REASON';
  END IF;
  SELECT g.* INTO v_goal FROM public.goals AS g
    WHERE g.user_id=v_user_id AND g.id=p_goal_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='GOAL_NOT_FOUND'; END IF;
  IF v_goal.archived_at IS NOT NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='GOAL_ALREADY_ARCHIVED'; END IF;
  UPDATE public.goals SET archived_at=pg_catalog.now(),
    archive_reason=CASE WHEN p_reason IS NULL THEN NULL ELSE pg_catalog.btrim(p_reason) END
    WHERE user_id=v_user_id AND id=p_goal_id;
  RETURN p_goal_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_goal(text,text,text,date,date,text,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.update_goal_details(uuid,text,text,text,date,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.add_goal_contribution(uuid,text,text,date,text,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.void_goal_contribution(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.archive_goal(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.create_goal(text,text,text,date,date,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_goal_details(uuid,text,text,text,date,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.add_goal_contribution(uuid,text,text,date,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.void_goal_contribution(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.archive_goal(uuid,text) TO authenticated;
