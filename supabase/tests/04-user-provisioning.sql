BEGIN;
INSERT INTO auth.users(id,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
VALUES ('11111111-1111-4111-8111-111111111111'::uuid,'{}'::jsonb,'{}'::jsonb,pg_catalog.now(),pg_catalog.now());
DO $$
DECLARE
  v_profile_count integer;
  v_category_count integer;
  v_actual text[];
  v_expected text[];
BEGIN
  SELECT pg_catalog.count(*) INTO v_profile_count FROM public.profiles
    WHERE user_id='11111111-1111-4111-8111-111111111111';
  SELECT pg_catalog.count(*) INTO v_category_count FROM public.categories
    WHERE user_id='11111111-1111-4111-8111-111111111111' AND default_key IS NOT NULL;
  SELECT pg_catalog.array_agg(c.name ORDER BY c.name COLLATE "C") INTO v_actual
    FROM public.categories AS c WHERE c.user_id='11111111-1111-4111-8111-111111111111' AND c.default_key IS NOT NULL;
  SELECT pg_catalog.array_agg(n ORDER BY n COLLATE "C") INTO v_expected FROM pg_catalog.unnest(ARRAY[
    'حقوق و دستمزد','درآمد پروژه‌ای','سایر درآمدها','خرید روزانه','مسکن و اجاره',
    'حمل‌ونقل','سلامت','تفریح و کافه','خرید قسطی'
  ]::text[]) AS expected(n);
  IF v_profile_count<>1 THEN RAISE EXCEPTION 'profile count was %',v_profile_count; END IF;
  IF v_category_count<>9 THEN RAISE EXCEPTION 'default category count was %',v_category_count; END IF;
  IF v_actual IS DISTINCT FROM v_expected THEN RAISE EXCEPTION 'default Persian category names differ'; END IF;

  PERFORM public._provision_user_rows('11111111-1111-4111-8111-111111111111');
  PERFORM public._provision_user_rows('11111111-1111-4111-8111-111111111111');
  INSERT INTO auth.users(id,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
  VALUES ('11111111-1111-4111-8111-111111111111'::uuid,'{}'::jsonb,'{}'::jsonb,pg_catalog.now(),pg_catalog.now())
  ON CONFLICT (id) DO NOTHING;
  IF (SELECT pg_catalog.count(*) FROM public.profiles WHERE user_id='11111111-1111-4111-8111-111111111111')<>1
     OR (SELECT pg_catalog.count(*) FROM public.categories WHERE user_id='11111111-1111-4111-8111-111111111111' AND default_key IS NOT NULL)<>9 THEN
    RAISE EXCEPTION 'provisioning retry duplicated rows';
  END IF;
END;
$$;
SELECT 4 AS checks,4 AS passed,0 AS failed;
ROLLBACK;
