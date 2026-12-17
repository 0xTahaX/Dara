BEGIN;
INSERT INTO auth.users(id,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
VALUES ('11111111-1111-4111-8111-111111111111'::uuid,'{}'::jsonb,'{}'::jsonb,pg_catalog.now(),pg_catalog.now());
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}',true);
DO $$
DECLARE v_account uuid; v_income uuid; v_expense uuid;
BEGIN
  v_account:=public.create_account('Uncategorized ledger','cash','IRT','100',NULL);
  v_income:=public.create_transaction('income',CURRENT_DATE,'10','IRT',v_account,NULL,'uncategorized income','optional-category-income');
  v_expense:=public.create_transaction('expense',CURRENT_DATE,'1','IRT',v_account,NULL,'uncategorized expense','optional-category-expense');
  IF NOT EXISTS(SELECT 1 FROM public.get_transactions(CURRENT_DATE,CURRENT_DATE) WHERE id=v_income AND category_id IS NULL)
     OR NOT EXISTS(SELECT 1 FROM public.get_transactions(CURRENT_DATE,CURRENT_DATE) WHERE id=v_expense AND category_id IS NULL) THEN
    RAISE EXCEPTION 'uncategorized income/expense did not round-trip with NULL category';
  END IF;
END;
$$;
RESET ROLE;
SELECT 2 AS checks,2 AS passed,0 AS failed;
ROLLBACK;
