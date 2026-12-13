BEGIN;
INSERT INTO auth.users(id,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
VALUES ('11111111-1111-4111-8111-111111111111'::uuid,'{}'::jsonb,'{}'::jsonb,pg_catalog.now(),pg_catalog.now());
SET CONSTRAINTS ALL IMMEDIATE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}',true);
DO $$
DECLARE
  v_checks integer:=0;
  v_account uuid;
  v_free_account uuid;
  v_category uuid;
  v_free_category uuid;
BEGIN
  v_account:=public.create_account('Referenced','cash','IRT','100',NULL);
  v_category:=public.create_category('Referenced expense','expense','home','--chart-1');
  PERFORM public.create_transaction('expense',CURRENT_DATE,'1','IRT',v_account,v_category,NULL,'delete-rule-tx');
  v_free_account:=public.create_account('Unused','cash','IRT','0',NULL);
  v_free_category:=public.create_category('Unused category','expense','coffee','--chart-2');
  BEGIN DELETE FROM public.accounts WHERE id=v_account; RAISE EXCEPTION 'referenced account delete unexpectedly succeeded';
  EXCEPTION WHEN foreign_key_violation THEN v_checks:=v_checks+1; END;
  BEGIN DELETE FROM public.categories WHERE id=v_category; RAISE EXCEPTION 'referenced category delete unexpectedly succeeded';
  EXCEPTION WHEN foreign_key_violation THEN v_checks:=v_checks+1; END;
  DELETE FROM public.accounts WHERE id=v_free_account;
  IF NOT FOUND THEN RAISE EXCEPTION 'unreferenced account could not be deleted'; END IF; v_checks:=v_checks+1;
  DELETE FROM public.categories WHERE id=v_free_category;
  IF NOT FOUND THEN RAISE EXCEPTION 'unreferenced category could not be deleted'; END IF; v_checks:=v_checks+1;
  IF v_checks<>4 THEN RAISE EXCEPTION 'expected four deletion-rule assertions; observed %',v_checks; END IF;
END;
$$;
RESET ROLE;
SELECT 4 AS checks,4 AS passed,0 AS failed;
ROLLBACK;
