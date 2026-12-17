ALTER TABLE public.assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assets FORCE ROW LEVEL SECURITY;
ALTER TABLE public.asset_valuations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.asset_valuations FORCE ROW LEVEL SECURITY;

CREATE POLICY assets_select_owner ON public.assets FOR SELECT TO authenticated
  USING (user_id=(SELECT auth.uid()));
CREATE POLICY asset_valuations_select_owner ON public.asset_valuations FOR SELECT TO authenticated
  USING (user_id=(SELECT auth.uid()));

-- Only non-sensitive safe columns are directly readable; all writes use RPCs.
GRANT SELECT(id,user_id,name,category,quantity,unit,currency_code,cost_basis_amount_minor,
  opened_on,note,archived_at,archive_reason,created_at,updated_at)
  ON public.assets TO authenticated;
GRANT SELECT(id,user_id,asset_id,currency_code,value_amount_minor,valued_on,note,status,
  voided_at,void_reason,idempotency_key,creation_order,created_at)
  ON public.asset_valuations TO authenticated;
REVOKE INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER
  ON public.assets,public.asset_valuations FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.guard_asset_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  IF TG_OP='DELETE' THEN
    IF pg_catalog.pg_trigger_depth()>1 THEN RETURN OLD; END IF;
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='ASSET_DELETE_FORBIDDEN';
  END IF;
  IF OLD.archived_at IS NOT NULL THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='ASSET_ARCHIVED';
  END IF;
  IF ROW(NEW.id,NEW.user_id,NEW.currency_code,NEW.created_at)
     IS DISTINCT FROM ROW(OLD.id,OLD.user_id,OLD.currency_code,OLD.created_at) THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='IMMUTABLE_ASSET_IDENTITY';
  END IF;
  IF NEW.archived_at IS DISTINCT FROM OLD.archived_at AND NEW.archived_at IS NULL THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='ASSET_ARCHIVE_IMMUTABLE';
  END IF;
  RETURN NEW;
END; $$;
CREATE OR REPLACE FUNCTION public.guard_asset_valuation_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  IF TG_OP='DELETE' THEN
    IF pg_catalog.pg_trigger_depth()>1 THEN RETURN OLD; END IF;
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='VALUATION_DELETE_FORBIDDEN';
  END IF;
  IF OLD.status='void' THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='ALREADY_VOID'; END IF;
  IF ROW(NEW.id,NEW.user_id,NEW.asset_id,NEW.currency_code,NEW.value_amount_minor,
      NEW.valued_on,NEW.note,NEW.idempotency_key,NEW.creation_order,NEW.created_at)
     IS DISTINCT FROM ROW(OLD.id,OLD.user_id,OLD.asset_id,OLD.currency_code,
      OLD.value_amount_minor,OLD.valued_on,OLD.note,OLD.idempotency_key,OLD.creation_order,OLD.created_at)
     OR NEW.status IS DISTINCT FROM 'void' THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='IMMUTABLE_ASSET_VALUATION';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER assets_guard_mutation BEFORE UPDATE OR DELETE ON public.assets
  FOR EACH ROW EXECUTE FUNCTION public.guard_asset_mutation();
CREATE TRIGGER asset_valuations_guard_mutation BEFORE UPDATE OR DELETE ON public.asset_valuations
  FOR EACH ROW EXECUTE FUNCTION public.guard_asset_valuation_mutation();

REVOKE ALL ON FUNCTION public.guard_asset_mutation() FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.guard_asset_valuation_mutation() FROM PUBLIC,anon,authenticated,service_role;
