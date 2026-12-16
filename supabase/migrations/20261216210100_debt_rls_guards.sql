-- Owner-readable safe columns only; all writes flow through RPCs.
CREATE POLICY debts_select_owner ON public.debts FOR SELECT TO authenticated
  USING (user_id=(SELECT auth.uid()));
CREATE POLICY debt_charges_select_owner ON public.debt_charges FOR SELECT TO authenticated
  USING (user_id=(SELECT auth.uid()));
CREATE POLICY debt_payments_select_owner ON public.debt_payments FOR SELECT TO authenticated
  USING (user_id=(SELECT auth.uid()));
GRANT SELECT(id,user_id,direction,counterparty,currency_code,due_date,reminder_days,note,
  rate_basis_points,archived_at,archive_reason,created_at,updated_at)
  ON public.debts TO authenticated;
GRANT SELECT(id,user_id,debt_id,charge_type,charged_on,note,status,voided_at,void_reason,created_at)
  ON public.debt_charges TO authenticated;
GRANT SELECT(id,user_id,debt_id,paid_on,currency_code,account_id,transaction_id,status,
  voided_at,void_reason,created_at) ON public.debt_payments TO authenticated;
REVOKE INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER
  ON public.debts,public.debt_charges,public.debt_payments FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.guard_debt_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  IF TG_OP='DELETE' THEN
    IF pg_catalog.pg_trigger_depth()>1 THEN RETURN OLD; END IF;
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='FINANCIAL_DELETE_FORBIDDEN';
  END IF;
  IF OLD.archived_at IS NOT NULL AND NEW.archived_at IS DISTINCT FROM OLD.archived_at THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='DEBT_ARCHIVE_IMMUTABLE';
  END IF;
  IF ROW(NEW.id,NEW.user_id,NEW.currency_code,NEW.created_at)
     IS DISTINCT FROM ROW(OLD.id,OLD.user_id,OLD.currency_code,OLD.created_at) THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='IMMUTABLE_DEBT_IDENTITY';
  END IF;
  IF ROW(NEW.direction,NEW.principal_amount_minor)
     IS DISTINCT FROM ROW(OLD.direction,OLD.principal_amount_minor)
     AND (EXISTS(SELECT 1 FROM public.debt_payments p WHERE p.user_id=OLD.user_id
          AND p.debt_id=OLD.id AND p.status='active')
       OR EXISTS(SELECT 1 FROM public.debt_charges c WHERE c.user_id=OLD.user_id
          AND c.debt_id=OLD.id AND c.status='active')) THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='DEBT_LOCKED_AFTER_ACTIVITY';
  END IF;
  RETURN NEW;
END; $$;
CREATE OR REPLACE FUNCTION public.guard_debt_charge_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  IF TG_OP='DELETE' THEN
    IF pg_catalog.pg_trigger_depth()>1 THEN RETURN OLD; END IF;
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='FINANCIAL_DELETE_FORBIDDEN';
  END IF;
  IF OLD.status='void' THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='ALREADY_VOID'; END IF;
  IF ROW(NEW.id,NEW.user_id,NEW.debt_id,NEW.charge_type,NEW.amount_minor,NEW.charged_on,
      NEW.note,NEW.created_at) IS DISTINCT FROM ROW(OLD.id,OLD.user_id,OLD.debt_id,
      OLD.charge_type,OLD.amount_minor,OLD.charged_on,OLD.note,OLD.created_at)
    OR NEW.status IS DISTINCT FROM 'void' THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='IMMUTABLE_DEBT_CHARGE';
  END IF;
  RETURN NEW;
END; $$;
CREATE OR REPLACE FUNCTION public.guard_debt_payment_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  IF TG_OP='DELETE' THEN
    IF pg_catalog.pg_trigger_depth()>1 THEN RETURN OLD; END IF;
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='FINANCIAL_DELETE_FORBIDDEN';
  END IF;
  IF OLD.status='void' THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='ALREADY_VOID'; END IF;
  IF ROW(NEW.id,NEW.user_id,NEW.debt_id,NEW.paid_on,NEW.amount_minor,NEW.currency_code,
      NEW.account_id,NEW.transaction_id,NEW.idempotency_key,NEW.created_at)
    IS DISTINCT FROM ROW(OLD.id,OLD.user_id,OLD.debt_id,OLD.paid_on,OLD.amount_minor,
      OLD.currency_code,OLD.account_id,OLD.transaction_id,OLD.idempotency_key,OLD.created_at)
    OR NEW.status IS DISTINCT FROM 'void' THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='IMMUTABLE_DEBT_PAYMENT';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER debts_guard_mutation BEFORE UPDATE OR DELETE ON public.debts
  FOR EACH ROW EXECUTE FUNCTION public.guard_debt_mutation();
CREATE TRIGGER debt_charges_guard_mutation BEFORE UPDATE OR DELETE ON public.debt_charges
  FOR EACH ROW EXECUTE FUNCTION public.guard_debt_charge_mutation();
CREATE TRIGGER debt_payments_guard_mutation BEFORE UPDATE OR DELETE ON public.debt_payments
  FOR EACH ROW EXECUTE FUNCTION public.guard_debt_payment_mutation();

REVOKE ALL ON FUNCTION public.guard_debt_mutation() FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.guard_debt_charge_mutation() FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.guard_debt_payment_mutation() FROM PUBLIC,anon,authenticated,service_role;
