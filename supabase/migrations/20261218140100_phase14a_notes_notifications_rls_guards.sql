CREATE OR REPLACE FUNCTION public.guard_note_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  IF TG_OP='DELETE' THEN
    IF pg_catalog.pg_trigger_depth()>1 THEN RETURN OLD; END IF;
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='NOTE_DELETE_FORBIDDEN';
  END IF;
  IF OLD.archived_at IS NOT NULL THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='NOTE_ARCHIVED';
  END IF;
  IF ROW(NEW.id,NEW.user_id,NEW.idempotency_key,NEW.created_at)
     IS DISTINCT FROM ROW(OLD.id,OLD.user_id,OLD.idempotency_key,OLD.created_at) THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='IMMUTABLE_NOTE_IDENTITY';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER notes_guard_mutation
  BEFORE UPDATE OR DELETE ON public.notes
  FOR EACH ROW EXECUTE FUNCTION public.guard_note_mutation();

CREATE OR REPLACE FUNCTION public.guard_notification_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  IF TG_OP='DELETE' THEN
    IF pg_catalog.pg_trigger_depth()>1 THEN RETURN OLD; END IF;
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='NOTIFICATION_DELETE_FORBIDDEN';
  END IF;
  IF ROW(NEW.id,NEW.user_id,NEW.notification_type,NEW.debt_id,NEW.installment_id,
         NEW.due_date,NEW.event_key,NEW.title,NEW.body,NEW.created_at)
     IS DISTINCT FROM
     ROW(OLD.id,OLD.user_id,OLD.notification_type,OLD.debt_id,OLD.installment_id,
         OLD.due_date,OLD.event_key,OLD.title,OLD.body,OLD.created_at) THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='IMMUTABLE_NOTIFICATION';
  END IF;
  IF (OLD.read_at IS NOT NULL AND NEW.read_at IS DISTINCT FROM OLD.read_at)
     OR (OLD.dismissed_at IS NOT NULL AND NEW.dismissed_at IS DISTINCT FROM OLD.dismissed_at) THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='NOTIFICATION_STATE_FINAL';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER notifications_guard_mutation
  BEFORE UPDATE OR DELETE ON public.notifications
  FOR EACH ROW EXECUTE FUNCTION public.guard_notification_mutation();

ALTER TABLE public.notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notes FORCE ROW LEVEL SECURITY;
CREATE POLICY notes_select_own ON public.notes
  FOR SELECT TO authenticated USING (user_id=auth.uid());
REVOKE ALL ON TABLE public.notes FROM PUBLIC,anon,authenticated,service_role;

ALTER TABLE public.user_notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_notification_preferences FORCE ROW LEVEL SECURITY;
CREATE POLICY user_notification_preferences_select_own ON public.user_notification_preferences
  FOR SELECT TO authenticated USING (user_id=auth.uid());
REVOKE ALL ON TABLE public.user_notification_preferences FROM PUBLIC,anon,authenticated,service_role;

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications FORCE ROW LEVEL SECURITY;
CREATE POLICY notifications_select_own ON public.notifications
  FOR SELECT TO authenticated USING (user_id=auth.uid());
REVOKE ALL ON TABLE public.notifications FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.guard_note_mutation() FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.guard_notification_mutation() FROM PUBLIC,anon,authenticated,service_role;
