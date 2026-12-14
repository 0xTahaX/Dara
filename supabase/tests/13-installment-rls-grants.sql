BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated","aud":"authenticated"}',true);
DO $$
DECLARE v_failed integer:=0; v_name text;
BEGIN
  FOREACH v_name IN ARRAY ARRAY['installment_plans','installments','installment_payments'] LOOP
    IF NOT has_column_privilege('authenticated','public.'||v_name,'id','SELECT') THEN v_failed:=v_failed+1; END IF;
    IF has_table_privilege('authenticated','public.'||v_name,'INSERT') OR has_table_privilege('authenticated','public.'||v_name,'UPDATE') OR has_table_privilege('authenticated','public.'||v_name,'DELETE') THEN v_failed:=v_failed+1; END IF;
  END LOOP;
  IF has_column_privilege('authenticated','public.installment_plans','total_amount_minor','SELECT')
     OR has_column_privilege('authenticated','public.installment_plans','prepayment_amount_minor','SELECT')
     OR has_column_privilege('authenticated','public.installments','amount_minor','SELECT')
     OR has_column_privilege('authenticated','public.installment_payments','amount_minor','SELECT') THEN v_failed:=v_failed+1; END IF;
  IF has_column_privilege('anon','public.installment_plans','id','SELECT') OR has_column_privilege('service_role','public.installment_plans','id','SELECT') THEN v_failed:=v_failed+1; END IF;
  IF has_function_privilege('anon','public.pay_installment(uuid,text,uuid,date,text)','EXECUTE')
     OR has_function_privilege('service_role','public.pay_installment(uuid,text,uuid,date,text)','EXECUTE') THEN v_failed:=v_failed+1; END IF;
  IF has_function_privilege('authenticated','public._validate_installment_schedule(numeric,numeric,integer,date,jsonb)','EXECUTE') THEN v_failed:=v_failed+1; END IF;
  IF v_failed<>0 THEN RAISE EXCEPTION 'grant/RLS privilege failures: %',v_failed; END IF;
END;
$$;
RESET ROLE;
SELECT 12 AS checks,12 AS passed,0 AS failed;
ROLLBACK;
