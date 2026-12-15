-- Correctly reject date changes on archived goals; applied as a new migration.
CREATE OR REPLACE FUNCTION public.guard_goal_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF pg_catalog.pg_trigger_depth() > 1 THEN RETURN OLD; END IF;
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='FINANCIAL_DELETE_FORBIDDEN';
  END IF;
  IF ROW(NEW.id,NEW.user_id,NEW.currency_code,NEW.start_date,NEW.created_at)
     IS DISTINCT FROM ROW(OLD.id,OLD.user_id,OLD.currency_code,OLD.start_date,OLD.created_at) THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='IMMUTABLE_GOAL_FIELDS';
  END IF;
  IF OLD.archived_at IS NOT NULL AND ROW(NEW.title,NEW.target_amount_minor,NEW.due_date,
      NEW.priority,NEW.note,NEW.archived_at,NEW.archive_reason)
     IS DISTINCT FROM ROW(OLD.title,OLD.target_amount_minor,OLD.due_date,
      OLD.priority,OLD.note,OLD.archived_at,OLD.archive_reason) THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='GOAL_ARCHIVED';
  END IF;
  RETURN NEW;
END;
$$;
