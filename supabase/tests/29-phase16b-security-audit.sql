-- Phase 16-B fail-closed security audit. Read-only catalog assertions; run in a
-- transaction and ROLLBACK. Update the manifest deliberately when app objects change.
BEGIN;
DO $$
DECLARE
  v_expected_tables text[] := ARRAY[
    'accounts','asset_valuations','assets','categories','debt_charges','debt_payments',
    'debts','goal_contributions','goals','installment_payments','installment_plans',
    'installments','notes','notifications','portfolio_trades','profiles',
    'trading_journal_entries','transactions','user_notification_preferences'
  ];
  v_expected_rpcs text[] := ARRAY[
    'add_asset_valuation','add_debt_charge','add_debt_payment','add_goal_contribution',
    'amend_transaction','archive_asset','archive_debt','archive_goal','archive_note',
    'cancel_installment_plan','close_portfolio_trade','create_account','create_asset',
    'create_category','create_debt','create_goal','create_installment_plan','create_note',
    'create_portfolio_trade','create_transaction','create_transfer','delete_my_account',
    'dismiss_notification','get_account_balances','get_asset_market_symbols','get_assets',
    'get_debts','get_goals','get_installment_plans','get_installment_reminder_days',
    'get_installments_due','get_notes','get_notification_unread_count','get_notifications',
    'get_period_totals','get_portfolio_market_data','get_portfolio_trades',
    'get_report_activity_flags','get_report_category_totals','get_report_monthly_totals',
    'get_transactions','mark_notification_read','pay_installment','save_trading_journal_entry',
    'set_asset_market_symbol','set_installment_reminder_days','set_portfolio_trade_mark_price',
    'set_portfolio_trade_market_symbol','sync_due_notifications','update_asset_details',
    'update_debt_details','update_goal_details','update_installment_plan_details',
    'update_installment_plan_schedule','update_my_profile_name','update_note',
    'verify_ledger_integrity','void_asset_valuation','void_debt_charge','void_debt_payment',
    'void_goal_contribution','void_installment_payment','void_portfolio_trade','void_transaction'
  ];
  v_actual_tables text[];
  v_actual_rpcs text[];
  v_table record;
  v_function record;
BEGIN
  SELECT COALESCE(pg_catalog.array_agg(c.relname::text ORDER BY c.relname), ARRAY[]::text[])
  INTO v_actual_tables
  FROM pg_catalog.pg_class AS c
  JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind IN ('r','p');

  SELECT COALESCE(pg_catalog.array_agg(DISTINCT p.proname::text ORDER BY p.proname::text), ARRAY[]::text[])
  INTO v_actual_rpcs
  FROM pg_catalog.pg_proc AS p
  JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.prokind = 'f'
    AND pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE');

  IF v_actual_tables IS DISTINCT FROM v_expected_tables THEN
    RAISE EXCEPTION 'table manifest drift: expected %, found %', v_expected_tables, v_actual_tables;
  END IF;
  IF v_actual_rpcs IS DISTINCT FROM v_expected_rpcs THEN
    RAISE EXCEPTION 'RPC manifest drift: expected %, found %', v_expected_rpcs, v_actual_rpcs;
  END IF;

  FOR v_table IN
    SELECT c.oid, c.relname, c.relrowsecurity, c.relforcerowsecurity
    FROM pg_catalog.pg_class AS c
    JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r','p')
  LOOP
    IF NOT v_table.relrowsecurity OR NOT v_table.relforcerowsecurity THEN
      RAISE EXCEPTION 'RLS must be enabled and forced: public.%', v_table.relname;
    END IF;
    IF pg_catalog.has_table_privilege('public', v_table.oid, 'SELECT')
       OR pg_catalog.has_table_privilege('public', v_table.oid, 'INSERT')
       OR pg_catalog.has_table_privilege('public', v_table.oid, 'UPDATE')
       OR pg_catalog.has_table_privilege('public', v_table.oid, 'DELETE')
       OR pg_catalog.has_table_privilege('public', v_table.oid, 'TRUNCATE')
       OR pg_catalog.has_table_privilege('public', v_table.oid, 'REFERENCES')
       OR pg_catalog.has_table_privilege('public', v_table.oid, 'TRIGGER')
       OR pg_catalog.has_table_privilege('anon', v_table.oid, 'SELECT')
       OR pg_catalog.has_table_privilege('anon', v_table.oid, 'INSERT')
       OR pg_catalog.has_table_privilege('anon', v_table.oid, 'UPDATE')
       OR pg_catalog.has_table_privilege('anon', v_table.oid, 'DELETE')
       OR pg_catalog.has_table_privilege('service_role', v_table.oid, 'SELECT')
       OR pg_catalog.has_table_privilege('service_role', v_table.oid, 'INSERT')
       OR pg_catalog.has_table_privilege('service_role', v_table.oid, 'UPDATE')
       OR pg_catalog.has_table_privilege('service_role', v_table.oid, 'DELETE')
       OR pg_catalog.has_table_privilege('anon', v_table.oid, 'TRUNCATE')
       OR pg_catalog.has_table_privilege('anon', v_table.oid, 'REFERENCES')
       OR pg_catalog.has_table_privilege('anon', v_table.oid, 'TRIGGER')
       OR pg_catalog.has_table_privilege('service_role', v_table.oid, 'TRUNCATE')
       OR pg_catalog.has_table_privilege('service_role', v_table.oid, 'REFERENCES')
       OR pg_catalog.has_table_privilege('service_role', v_table.oid, 'TRIGGER') THEN
      RAISE EXCEPTION 'anon/service_role table grant found: public.%', v_table.relname;
    END IF;
    IF pg_catalog.has_table_privilege('authenticated', v_table.oid, 'INSERT')
       OR pg_catalog.has_table_privilege('authenticated', v_table.oid, 'UPDATE')
       OR pg_catalog.has_table_privilege('authenticated', v_table.oid, 'DELETE')
       OR pg_catalog.has_table_privilege('authenticated', v_table.oid, 'TRUNCATE')
       OR pg_catalog.has_table_privilege('authenticated', v_table.oid, 'REFERENCES')
       OR pg_catalog.has_table_privilege('authenticated', v_table.oid, 'TRIGGER')
       OR pg_catalog.has_any_column_privilege('authenticated', v_table.oid, 'INSERT')
       OR pg_catalog.has_any_column_privilege('authenticated', v_table.oid, 'UPDATE') THEN
      RAISE EXCEPTION 'authenticated direct DML grant found: public.%', v_table.relname;
    END IF;
    IF pg_catalog.has_any_column_privilege('public', v_table.oid, 'SELECT')
       OR pg_catalog.has_any_column_privilege('public', v_table.oid, 'INSERT')
       OR pg_catalog.has_any_column_privilege('public', v_table.oid, 'UPDATE')
       OR pg_catalog.has_any_column_privilege('public', v_table.oid, 'REFERENCES')
       OR pg_catalog.has_any_column_privilege('anon', v_table.oid, 'SELECT')
       OR pg_catalog.has_any_column_privilege('anon', v_table.oid, 'INSERT')
       OR pg_catalog.has_any_column_privilege('anon', v_table.oid, 'UPDATE')
       OR pg_catalog.has_any_column_privilege('anon', v_table.oid, 'REFERENCES')
       OR pg_catalog.has_any_column_privilege('service_role', v_table.oid, 'SELECT')
       OR pg_catalog.has_any_column_privilege('service_role', v_table.oid, 'INSERT')
       OR pg_catalog.has_any_column_privilege('service_role', v_table.oid, 'UPDATE')
       OR pg_catalog.has_any_column_privilege('service_role', v_table.oid, 'REFERENCES') THEN
      RAISE EXCEPTION 'public/anon/service_role column grant found: public.%', v_table.relname;
    END IF;
    IF EXISTS (
      SELECT 1 FROM pg_catalog.pg_attribute AS a
      WHERE a.attrelid = v_table.oid AND a.attnum > 0 AND NOT a.attisdropped
        AND (pg_catalog.has_column_privilege('authenticated', v_table.oid, a.attnum, 'INSERT')
          OR pg_catalog.has_column_privilege('authenticated', v_table.oid, a.attnum, 'UPDATE'))
    ) THEN
      RAISE EXCEPTION 'authenticated column DML grant found: public.%', v_table.relname;
    END IF;
    IF EXISTS (
      SELECT 1 FROM pg_catalog.pg_attribute AS a
      WHERE a.attrelid = v_table.oid AND a.attnum > 0 AND NOT a.attisdropped AND a.attname = 'user_id'
    ) AND NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_constraint AS fk
      WHERE fk.contype = 'f' AND fk.conrelid = v_table.oid
        AND fk.confrelid = 'auth.users'::pg_catalog.regclass AND fk.confdeltype = 'c'
        AND EXISTS (
          SELECT 1 FROM pg_catalog.unnest(fk.conkey) AS key(attnum)
          JOIN pg_catalog.pg_attribute AS a ON a.attrelid = fk.conrelid AND a.attnum = key.attnum
          WHERE a.attname = 'user_id'
        )
    ) THEN
      RAISE EXCEPTION 'user_id table missing auth.users ON DELETE CASCADE: public.%', v_table.relname;
    END IF;
  END LOOP;

  -- Public API functions: no unsafe EXECUTE grants, definer boundary, owner check.
  FOR v_function IN
    SELECT p.oid, p.proname, p.prosecdef, p.proconfig, p.prosrc,
      pg_catalog.has_function_privilege('public', p.oid, 'EXECUTE') AS public_exec,
      pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_exec,
      pg_catalog.has_function_privilege('service_role', p.oid, 'EXECUTE') AS service_exec,
      pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_exec
    FROM pg_catalog.pg_proc AS p
    JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prokind = 'f'
  LOOP
    IF v_function.public_exec OR v_function.anon_exec OR v_function.service_exec THEN
      RAISE EXCEPTION 'unsafe function EXECUTE grant: public.%', v_function.proname;
    END IF;
    IF v_function.auth_exec AND (NOT v_function.prosecdef
       OR NOT ('search_path=""' = ANY(COALESCE(v_function.proconfig, ARRAY[]::text[])))
       OR pg_catalog.strpos(pg_catalog.lower(v_function.prosrc), 'auth.uid') = 0) THEN
      RAISE EXCEPTION 'RPC lacks SECURITY DEFINER, empty search_path or auth.uid owner check: public.%', v_function.proname;
    END IF;
    IF v_function.prosecdef AND NOT ('search_path=""' = ANY(COALESCE(v_function.proconfig, ARRAY[]::text[]))) THEN
      RAISE EXCEPTION 'SECURITY DEFINER routine must set empty search_path: public.%', v_function.proname;
    END IF;
    IF v_function.prosecdef AND NOT v_function.auth_exec
       AND v_function.proname NOT IN ('provision_new_auth_user','rls_auto_enable','_account_balance_minor') THEN
      RAISE EXCEPTION 'unmanifested internal SECURITY DEFINER routine: public.%', v_function.proname;
    END IF;
  END LOOP;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_event_trigger AS e
    WHERE e.evtname = 'rls_auto_enable_public'
      AND e.evtfoid = 'public.rls_auto_enable()'::pg_catalog.regprocedure
  ) THEN
    RAISE EXCEPTION 'expected public RLS auto-enable event trigger is missing';
  END IF;
END;
$$;
SELECT 'phase16b_security_audit' AS test_name, 'PASS' AS result,
  19 AS expected_app_tables, 64 AS expected_authenticated_rpcs;
ROLLBACK;
