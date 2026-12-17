-- Phase 16-B: enforce the RPC-only DML boundary and expose a read-only
-- integrity verifier scoped to auth.uid().

-- App writes must go through owner-checked SECURITY DEFINER RPCs.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon, authenticated, service_role;

-- Revoke legacy column-level grants too (table-level REVOKE does not remove them).
REVOKE UPDATE (name, account_type, institution) ON TABLE public.accounts FROM authenticated;
REVOKE DELETE ON TABLE public.accounts FROM authenticated;
REVOKE UPDATE (name, icon_key, color_token) ON TABLE public.categories FROM authenticated;
REVOKE DELETE ON TABLE public.categories FROM authenticated;
REVOKE UPDATE (display_name, avatar_url, locale, timezone, base_currency_code)
  ON TABLE public.profiles FROM authenticated;

CREATE OR REPLACE FUNCTION public.update_my_profile_name(p_display_name text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_updated_user_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'UNAUTHORIZED';
  END IF;
  IF p_display_name IS NULL OR pg_catalog.length(pg_catalog.btrim(p_display_name)) NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'INVALID_PROFILE_NAME';
  END IF;
  UPDATE public.profiles
  SET display_name = pg_catalog.btrim(p_display_name)
  WHERE user_id = v_user_id
  RETURNING user_id INTO v_updated_user_id;
  IF v_updated_user_id IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'PROFILE_NOT_FOUND';
  END IF;
  RETURN v_updated_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.update_my_profile_name(text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_my_profile_name(text) TO authenticated;

-- Keep helper functions invoker-security; their only call sites run inside
-- owner-checked SECURITY DEFINER RPCs or the auth provisioning trigger.
CREATE OR REPLACE FUNCTION public._debt_remaining_minor(p_user_id uuid, p_debt_id uuid)
RETURNS numeric
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT d.principal_amount_minor
    + COALESCE((SELECT pg_catalog.sum(c.amount_minor)
      FROM public.debt_charges AS c
      WHERE c.user_id = p_user_id AND c.debt_id = p_debt_id AND c.status = 'active'), 0::numeric)
    - COALESCE((SELECT pg_catalog.sum(p.amount_minor)
      FROM public.debt_payments AS p
      WHERE p.user_id = p_user_id AND p.debt_id = p_debt_id AND p.status = 'active'), 0::numeric)
  FROM public.debts AS d
  WHERE d.user_id = p_user_id AND d.id = p_debt_id AND p_user_id = auth.uid()
$$;

CREATE OR REPLACE FUNCTION public._provision_user_rows(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (user_id)
  VALUES (p_user_id)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.categories (user_id, name, category_type, icon_key, color_token, default_key)
  VALUES
    (p_user_id, 'حقوق و دستمزد', 'income', 'briefcase', '--chart-1', 'salary'),
    (p_user_id, 'درآمد پروژه‌ای', 'income', 'sparkles', '--chart-2', 'freelance'),
    (p_user_id, 'سایر درآمدها', 'income', 'coins', '--chart-3', 'investment-income'),
    (p_user_id, 'خرید روزانه', 'expense', 'shopping-bag', '--chart-4', 'groceries'),
    (p_user_id, 'مسکن و اجاره', 'expense', 'home', '--chart-5', 'housing'),
    (p_user_id, 'حمل‌ونقل', 'expense', 'car', '--chart-6', 'transport'),
    (p_user_id, 'سلامت', 'expense', 'heart', '--chart-2', 'health'),
    (p_user_id, 'تفریح و کافه', 'expense', 'coffee', '--chart-3', 'leisure'),
    (p_user_id, 'خرید قسطی', 'expense', 'credit-card', '--chart-5', 'installment')
  ON CONFLICT (user_id, default_key) DO NOTHING;
END;
$$;

CREATE OR REPLACE FUNCTION public._validate_installment_schedule(
  p_total numeric,
  p_prepayment numeric,
  p_count integer,
  p_first_due_date date,
  p_schedule jsonb
)
RETURNS void
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_item jsonb;
  v_sequence integer;
  v_due_date date;
  v_previous_date date;
  v_amount numeric;
  v_sum numeric := 0;
  v_index integer := 0;
  v_date_text text;
  v_amount_text text;
BEGIN
  IF p_count IS NULL OR p_count < 1 THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'INVALID_INSTALLMENT_COUNT';
  END IF;
  IF p_schedule IS NULL OR pg_catalog.jsonb_typeof(p_schedule) <> 'array'
     OR pg_catalog.jsonb_array_length(p_schedule) <> p_count THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'INVALID_INSTALLMENT_COUNT';
  END IF;
  FOR v_item IN SELECT value FROM pg_catalog.jsonb_array_elements(p_schedule) AS e(value) LOOP
    v_index := v_index + 1;
    IF pg_catalog.jsonb_typeof(v_item) <> 'object'
       OR (v_item->>'sequence_no') !~ '^[1-9][0-9]*$' THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'INVALID_SCHEDULE';
    END IF;
    BEGIN
      v_sequence := (v_item->>'sequence_no')::integer;
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'INVALID_SCHEDULE';
    END;
    IF v_sequence <> v_index THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'INVALID_SCHEDULE';
    END IF;
    v_date_text := v_item->>'due_date';
    IF v_date_text IS NULL OR v_date_text !~ '^\d{4}-\d{2}-\d{2}$' THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'INVALID_DATE';
    END IF;
    BEGIN
      v_due_date := v_date_text::date;
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'INVALID_DATE';
    END;
    IF pg_catalog.to_char(v_due_date, 'YYYY-MM-DD') <> v_date_text
       OR (v_index = 1 AND v_due_date <> p_first_due_date)
       OR (v_previous_date IS NOT NULL AND v_due_date <= v_previous_date) THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'INVALID_SCHEDULE';
    END IF;
    v_previous_date := v_due_date;
    v_amount_text := v_item->>'amount_minor';
    IF v_amount_text IS NULL OR v_amount_text !~ '^[1-9][0-9]*$' THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'INVALID_AMOUNT';
    END IF;
    BEGIN
      v_amount := v_amount_text::numeric;
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'INVALID_AMOUNT';
    END;
    IF v_amount <= 0 OR v_amount >= 1e38::numeric OR v_amount <> pg_catalog.trunc(v_amount) THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'INVALID_AMOUNT';
    END IF;
    v_sum := v_sum + v_amount;
  END LOOP;
  IF v_sum + p_prepayment <> p_total THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'INVALID_SCHEDULE';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.assert_installment_payment_transaction()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_payment public.installment_payments%ROWTYPE;
  v_plan public.installment_plans%ROWTYPE;
  v_installment public.installments%ROWTYPE;
  v_transaction public.transactions%ROWTYPE;
  v_default_category uuid;
  v_active_paid numeric;
BEGIN
  SELECT p.* INTO v_payment FROM public.installment_payments AS p
  WHERE p.user_id = NEW.user_id AND p.transaction_id = NEW.transaction_id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT t.* INTO v_transaction FROM public.transactions AS t
  WHERE t.user_id = v_payment.user_id AND t.id = v_payment.transaction_id;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'PAYMENT_TRANSACTION_MISMATCH'; END IF;
  SELECT p.* INTO v_plan FROM public.installment_plans AS p
  WHERE p.user_id = v_payment.user_id AND p.id = v_payment.plan_id;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'PLAN_NOT_FOUND'; END IF;
  SELECT c.id INTO v_default_category FROM public.categories AS c
  WHERE c.user_id = v_payment.user_id AND c.default_key = 'installment' AND c.category_type = 'expense';
  IF v_transaction.type <> 'expense' OR v_transaction.amount_minor <> v_payment.amount_minor
     OR v_transaction.currency_code <> v_payment.currency_code
     OR v_transaction.account_id <> v_payment.account_id
     OR v_transaction.transaction_date <> v_payment.paid_on
     OR v_transaction.category_id IS DISTINCT FROM v_default_category
     OR v_transaction.status <> v_payment.status THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'PAYMENT_TRANSACTION_MISMATCH';
  END IF;
  IF v_payment.kind = 'prepayment' THEN
    IF v_payment.installment_id IS NOT NULL OR v_payment.amount_minor <> v_plan.prepayment_amount_minor THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'PAYMENT_PLAN_MISMATCH';
    END IF;
  ELSE
    SELECT i.* INTO v_installment FROM public.installments AS i
    WHERE i.user_id = v_payment.user_id AND i.id = v_payment.installment_id AND i.plan_id = v_payment.plan_id;
    IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'INSTALLMENT_NOT_FOUND'; END IF;
    SELECT COALESCE(pg_catalog.sum(p.amount_minor), 0::numeric) INTO v_active_paid
    FROM public.installment_payments AS p
    WHERE p.user_id = v_payment.user_id AND p.installment_id = v_payment.installment_id AND p.status = 'active';
    IF v_active_paid > v_installment.amount_minor THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'OVERPAYMENT';
    END IF;
  END IF;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.rls_auto_enable()
RETURNS event_trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_command record;
  v_table name;
BEGIN
  FOR v_command IN
    SELECT * FROM pg_catalog.pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table', 'partitioned table')
      AND schema_name = 'public'
  LOOP
    SELECT c.relname INTO v_table FROM pg_catalog.pg_class AS c WHERE c.oid = v_command.objid;
    IF v_table IS NOT NULL THEN
      EXECUTE pg_catalog.format('ALTER TABLE IF EXISTS %I.%I ENABLE ROW LEVEL SECURITY', v_command.schema_name, v_table);
      EXECUTE pg_catalog.format('ALTER TABLE IF EXISTS %I.%I FORCE ROW LEVEL SECURITY', v_command.schema_name, v_table);
    END IF;
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.verify_ledger_integrity()
RETURNS TABLE(issue_code text, violation_count bigint)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'UNAUTHORIZED';
  END IF;

  RETURN QUERY
  SELECT 'INSTALLMENT_PAYMENT_TRANSACTION_MISMATCH'::text, pg_catalog.count(*)::bigint
  FROM public.installment_payments AS p
  LEFT JOIN public.transactions AS t ON t.user_id = p.user_id AND t.id = p.transaction_id
  LEFT JOIN public.installment_plans AS plan ON plan.user_id = p.user_id AND plan.id = p.plan_id
  LEFT JOIN public.categories AS category ON category.user_id = p.user_id
    AND category.default_key = 'installment' AND category.category_type = 'expense'
  WHERE p.user_id = v_user_id AND (
    t.id IS NULL OR plan.id IS NULL OR t.type <> 'expense'
    OR t.amount_minor <> p.amount_minor OR t.currency_code <> p.currency_code
    OR t.account_id <> p.account_id OR t.transaction_date <> p.paid_on
    OR t.category_id IS DISTINCT FROM category.id OR t.status <> p.status
    OR (p.kind = 'prepayment' AND (p.installment_id IS NOT NULL OR p.amount_minor <> plan.prepayment_amount_minor))
    OR (p.kind = 'installment' AND NOT EXISTS (
      SELECT 1 FROM public.installments AS i
      WHERE i.user_id = p.user_id AND i.id = p.installment_id AND i.plan_id = p.plan_id))
  )
  UNION ALL
  SELECT 'DEBT_PAYMENT_TRANSACTION_MISMATCH'::text, pg_catalog.count(*)::bigint
  FROM public.debt_payments AS p
  LEFT JOIN public.transactions AS t ON t.user_id = p.user_id AND t.id = p.transaction_id
  LEFT JOIN public.debts AS debt ON debt.user_id = p.user_id AND debt.id = p.debt_id
  WHERE p.user_id = v_user_id AND (
    t.id IS NULL OR debt.id IS NULL
    OR t.type <> CASE WHEN debt.direction = 'i_owe' THEN 'expense' ELSE 'income' END
    OR t.amount_minor <> p.amount_minor OR t.currency_code <> p.currency_code
    OR t.account_id <> p.account_id OR t.transaction_date <> p.paid_on
    OR t.category_id IS NOT NULL OR t.status <> p.status
  )
  UNION ALL
  SELECT 'ACTIVE_TRANSACTION_LINKED_TO_VOID_PAYMENT'::text, pg_catalog.count(*)::bigint
  FROM public.transactions AS t
  WHERE t.user_id = v_user_id AND t.status = 'active' AND (
    EXISTS (SELECT 1 FROM public.installment_payments AS p
      WHERE p.user_id = v_user_id AND p.transaction_id = t.id AND p.status = 'void')
    OR EXISTS (SELECT 1 FROM public.debt_payments AS p
      WHERE p.user_id = v_user_id AND p.transaction_id = t.id AND p.status = 'void')
  )
  UNION ALL
  SELECT 'INSTALLMENT_PLAN_SCHEDULE_SUM_MISMATCH'::text, pg_catalog.count(*)::bigint
  FROM public.installment_plans AS plan
  WHERE plan.user_id = v_user_id AND plan.total_amount_minor <>
    plan.prepayment_amount_minor + COALESCE((SELECT pg_catalog.sum(i.amount_minor)
      FROM public.installments AS i WHERE i.user_id = plan.user_id AND i.plan_id = plan.id), 0::numeric)
  UNION ALL
  SELECT 'INSTALLMENT_PLAN_OVERPAID'::text, pg_catalog.count(*)::bigint
  FROM public.installment_plans AS plan
  WHERE plan.user_id = v_user_id AND COALESCE((SELECT pg_catalog.sum(p.amount_minor)
      FROM public.installment_payments AS p WHERE p.user_id = plan.user_id
      AND p.plan_id = plan.id AND p.status = 'active'), 0::numeric) > plan.total_amount_minor
  UNION ALL
  SELECT 'INSTALLMENT_DUE_OVERPAID'::text, pg_catalog.count(*)::bigint
  FROM public.installments AS installment
  WHERE installment.user_id = v_user_id AND COALESCE((SELECT pg_catalog.sum(p.amount_minor)
      FROM public.installment_payments AS p WHERE p.user_id = installment.user_id
      AND p.installment_id = installment.id AND p.status = 'active'), 0::numeric) > installment.amount_minor
  UNION ALL
  SELECT 'DEBT_OVERPAID'::text, pg_catalog.count(*)::bigint
  FROM public.debts AS debt
  WHERE debt.user_id = v_user_id AND debt.principal_amount_minor
    + COALESCE((SELECT pg_catalog.sum(c.amount_minor) FROM public.debt_charges AS c
      WHERE c.user_id = debt.user_id AND c.debt_id = debt.id AND c.status = 'active'), 0::numeric)
    < COALESCE((SELECT pg_catalog.sum(p.amount_minor) FROM public.debt_payments AS p
      WHERE p.user_id = debt.user_id AND p.debt_id = debt.id AND p.status = 'active'), 0::numeric)
  UNION ALL
  SELECT 'PAYMENT_TRANSACTION_LINKED_MORE_THAN_ONCE'::text, pg_catalog.count(*)::bigint
  FROM (
    SELECT linked.transaction_id
    FROM (
      SELECT p.transaction_id FROM public.installment_payments AS p WHERE p.user_id = v_user_id
      UNION ALL
      SELECT p.transaction_id FROM public.debt_payments AS p WHERE p.user_id = v_user_id
    ) AS linked
    GROUP BY linked.transaction_id HAVING pg_catalog.count(*) > 1
  ) AS duplicates;
END;
$$;

REVOKE ALL ON FUNCTION public.verify_ledger_integrity() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.verify_ledger_integrity() TO authenticated;
