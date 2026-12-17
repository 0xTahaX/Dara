-- Phase 16-B runtime isolation matrix over the authenticated RPC manifest and
-- every public user_id table. All fixture/mutation work rolls back at the end.
BEGIN;
INSERT INTO auth.users(id,aud,role,email,raw_app_meta_data,raw_user_meta_data)
VALUES
 ('1616b200-0000-4000-8000-000000000001','authenticated','authenticated','phase16b-matrix-a@example.invalid','{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb),
 ('1616b200-0000-4000-8000-000000000002','authenticated','authenticated','phase16b-matrix-b@example.invalid','{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb);

CREATE TEMP TABLE matrix_fixtures(object_name text PRIMARY KEY, object_id uuid NOT NULL);
CREATE TEMP TABLE matrix_snapshots(table_name text PRIMARY KEY, rows jsonb NOT NULL);
CREATE TEMP TABLE matrix_table_results(table_name text PRIMARY KEY, direct_read text, unchanged text);
CREATE TEMP TABLE matrix_rpc_results(rpc_name text PRIMARY KEY, outcome text, detail text);
GRANT SELECT,INSERT,UPDATE,DELETE ON matrix_fixtures,matrix_snapshots,matrix_table_results,matrix_rpc_results TO authenticated;

SET LOCAL ROLE authenticated;
DO $$
DECLARE
  v_user_a uuid := '1616b200-0000-4000-8000-000000000001';
  v_account uuid; v_account2 uuid; v_category uuid; v_tx uuid;
  v_asset uuid; v_valuation uuid; v_debt uuid; v_charge uuid; v_debt_payment uuid;
  v_goal uuid; v_contribution uuid; v_plan uuid; v_installment uuid; v_installment_payment uuid;
  v_trade uuid; v_note uuid; v_notification uuid; v_row record; v_table_name text; v_rows jsonb;
BEGIN
  PERFORM pg_catalog.set_config('request.jwt.claims',
    '{"sub":"1616b200-0000-4000-8000-000000000001","role":"authenticated","aud":"authenticated"}',true);
  v_account := public.create_account('Matrix A cash','cash','IRT','1000000',NULL);
  v_account2 := public.create_account('Matrix A wallet','wallet','IRT','100000',NULL);
  v_category := public.create_category('Matrix A expense','expense','shopping-bag','--chart-2');
  v_tx := public.create_transaction('expense',CURRENT_DATE,'100','IRT',v_account,v_category,'Matrix A transaction','matrix-a-tx');
  v_asset := public.create_asset('Matrix A gold','gold_fx','1','g','100',CURRENT_DATE-1,'fixture','100',CURRENT_DATE,'matrix-a-asset');
  SELECT latest_valuation_id INTO v_valuation FROM public.get_assets(false) WHERE asset_id=v_asset;
  v_debt := public.create_debt('i_owe','Matrix A debt','10000',CURRENT_DATE,3,'fixture',0);
  v_charge := public.add_debt_charge(v_debt,'fee','10',CURRENT_DATE,'fixture');
  SELECT payment_id INTO v_debt_payment FROM public.add_debt_payment(v_debt,'1',v_account,CURRENT_DATE,'matrix-a-debt-payment');
  v_goal := public.create_goal('Matrix A goal','10000','IRT',CURRENT_DATE,CURRENT_DATE+30,'medium','fixture');
  SELECT contribution_id INTO v_contribution FROM public.add_goal_contribution(v_goal,'1','IRT',CURRENT_DATE,'fixture','matrix-a-goal-contribution');
  SELECT plan_id,installment_ids[1] INTO v_plan,v_installment
  FROM public.create_installment_plan('Matrix A plan','Store','fixture','1000','0',1,1,CURRENT_DATE+3,NULL,
    pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object('sequence_no',1,'due_date',(CURRENT_DATE+3)::text,'amount_minor','1000')),
    'matrix-a-plan',CURRENT_DATE);
  SELECT payment_id INTO v_installment_payment FROM public.pay_installment(v_installment,'1',v_account,CURRENT_DATE,'matrix-a-installment-payment');
  v_trade := public.create_portfolio_trade('BTC','Bitcoin','buy','0.5','100','0','IRT',CURRENT_DATE,'open',NULL,'matrix-a-trade');
  PERFORM public.set_portfolio_trade_market_symbol(v_trade,'nobitex:btc-rls','IRT');
  PERFORM public.set_portfolio_trade_mark_price(v_trade,'IRT','100',CURRENT_DATE,'Nobitex',pg_catalog.statement_timestamp());
  PERFORM public.save_trading_journal_entry(v_trade,CURRENT_DATE,'breakout','آرام','fixture','fixture');
  v_note := public.create_note('Matrix A note','fixture',NULL,NULL,'matrix-a-note');
  PERFORM public.set_installment_reminder_days(3);
  PERFORM public.sync_due_notifications(CURRENT_DATE);
  SELECT notification_id INTO v_notification FROM public.get_notifications(false,20) ORDER BY created_at LIMIT 1;

  INSERT INTO pg_temp.matrix_fixtures VALUES
   ('auth_user',v_user_a),('account',v_account),('account2',v_account2),('category',v_category),('transaction',v_tx),
   ('asset',v_asset),('valuation',v_valuation),('debt',v_debt),('debt_charge',v_charge),('debt_payment',v_debt_payment),
   ('goal',v_goal),('goal_contribution',v_contribution),('installment_plan',v_plan),('installment',v_installment),
   ('installment_payment',v_installment_payment),('portfolio_trade',v_trade),('note',v_note),('notification',v_notification);

END;
$$;
RESET ROLE;

-- Snapshot full rows as the test runner, not as authenticated: app grants
-- intentionally expose only selected safe columns, not every owner-table column.
DO $$
DECLARE v_row record; v_table_name text; v_rows jsonb; v_user_a uuid:='1616b200-0000-4000-8000-000000000001';
BEGIN
  FOR v_row IN
    SELECT c.relname FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
    JOIN pg_catalog.pg_attribute a ON a.attrelid=c.oid AND a.attname='user_id' AND a.attnum>0 AND NOT a.attisdropped
    WHERE n.nspname='public' AND c.relkind IN ('r','p') ORDER BY c.relname
  LOOP
    v_table_name:=v_row.relname;
    EXECUTE pg_catalog.format(
      'SELECT COALESCE(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) ORDER BY pg_catalog.to_jsonb(t)::text), ''[]''::jsonb) FROM public.%I t WHERE user_id=$1',
      v_table_name) INTO v_rows USING v_user_a;
    IF pg_catalog.jsonb_array_length(v_rows)=0 THEN RAISE EXCEPTION 'fixture did not seed public.%',v_table_name; END IF;
    INSERT INTO pg_temp.matrix_snapshots VALUES(v_table_name,v_rows);
    INSERT INTO pg_temp.matrix_table_results VALUES(v_table_name,'pending','pending');
  END LOOP;
END;
$$;

SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claims',
  '{"sub":"1616b200-0000-4000-8000-000000000002","role":"authenticated","aud":"authenticated"}',true);
DO $$
DECLARE
  v_user_a uuid := '1616b200-0000-4000-8000-000000000001';
  v_fn record; v_table record; v_i integer; v_arg text; v_type text; v_expr text; v_args text;
  v_sql text; v_value text; v_result text; v_error text; v_sqlstate text;
  v_object_id uuid; v_foreign_id boolean; v_rpc_count integer:=0; v_visible boolean;
  v_monthly jsonb := pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
    'month','1405-09','from',CURRENT_DATE,'to',CURRENT_DATE));
BEGIN
  -- Direct table reads: either forced RLS hides owner A's row or SELECT is denied.
  FOR v_table IN SELECT table_name FROM pg_temp.matrix_table_results ORDER BY table_name LOOP
    BEGIN
      EXECUTE pg_catalog.format('SELECT EXISTS(SELECT 1 FROM public.%I WHERE user_id=$1)',v_table.table_name)
        INTO v_visible USING v_user_a;
      IF v_visible THEN RAISE EXCEPTION 'cross-owner direct SELECT: public.%',v_table.table_name; END IF;
      UPDATE pg_temp.matrix_table_results SET direct_read='PASS_RLS_HIDDEN' WHERE table_name=v_table.table_name;
    EXCEPTION WHEN insufficient_privilege THEN
      UPDATE pg_temp.matrix_table_results SET direct_read='PASS_SELECT_REVOKED' WHERE table_name=v_table.table_name;
    END;
  END LOOP;

  FOR v_fn IN
    SELECT p.proname,p.pronargs::integer AS arg_count,p.proargnames,p.proargtypes::oid[] AS arg_types,p.proretset
    FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND p.prokind='f'
      AND pg_catalog.has_function_privilege('authenticated',p.oid,'EXECUTE')
    ORDER BY p.proname
  LOOP
    IF v_fn.proname='delete_my_account' THEN CONTINUE; END IF;
    v_args:=''; v_foreign_id:=false;
    IF v_fn.arg_count>0 THEN
      FOR v_i IN 1..v_fn.arg_count LOOP
        v_arg:=v_fn.proargnames[v_i];
        v_type:=pg_catalog.format_type(v_fn.arg_types[v_i-1],NULL);
        v_expr:=NULL;
        IF v_type='uuid' THEN
          v_object_id:=CASE v_arg
            WHEN 'p_asset_id' THEN (SELECT object_id FROM pg_temp.matrix_fixtures WHERE object_name='asset')
            WHEN 'p_valuation_id' THEN (SELECT object_id FROM pg_temp.matrix_fixtures WHERE object_name='valuation')
            WHEN 'p_debt_id' THEN (SELECT object_id FROM pg_temp.matrix_fixtures WHERE object_name='debt')
            WHEN 'p_charge_id' THEN (SELECT object_id FROM pg_temp.matrix_fixtures WHERE object_name='debt_charge')
            WHEN 'p_payment_id' THEN (SELECT object_id FROM pg_temp.matrix_fixtures WHERE object_name=CASE WHEN v_fn.proname='void_installment_payment' THEN 'installment_payment' ELSE 'debt_payment' END)
            WHEN 'p_user_id' THEN (SELECT object_id FROM pg_temp.matrix_fixtures WHERE object_name='auth_user')
            WHEN 'p_goal_id' THEN (SELECT object_id FROM pg_temp.matrix_fixtures WHERE object_name='goal')
            WHEN 'p_contribution_id' THEN (SELECT object_id FROM pg_temp.matrix_fixtures WHERE object_name='goal_contribution')
            WHEN 'p_plan_id' THEN (SELECT object_id FROM pg_temp.matrix_fixtures WHERE object_name='installment_plan')
            WHEN 'p_installment_id' THEN (SELECT object_id FROM pg_temp.matrix_fixtures WHERE object_name='installment')
            WHEN 'p_transaction_id' THEN (SELECT object_id FROM pg_temp.matrix_fixtures WHERE object_name='transaction')
            WHEN 'p_trade_id' THEN (SELECT object_id FROM pg_temp.matrix_fixtures WHERE object_name='portfolio_trade')
            WHEN 'p_note_id' THEN (SELECT object_id FROM pg_temp.matrix_fixtures WHERE object_name='note')
            WHEN 'p_notification_id' THEN (SELECT object_id FROM pg_temp.matrix_fixtures WHERE object_name='notification')
            WHEN 'p_from_account_id' THEN (SELECT object_id FROM pg_temp.matrix_fixtures WHERE object_name='account')
            WHEN 'p_to_account_id' THEN (SELECT object_id FROM pg_temp.matrix_fixtures WHERE object_name='account2')
            WHEN 'p_target_id' THEN (SELECT object_id FROM pg_temp.matrix_fixtures WHERE object_name='debt')
            WHEN 'p_prepayment_account_id' THEN (SELECT object_id FROM pg_temp.matrix_fixtures WHERE object_name='account')
            WHEN 'p_account_id' THEN (SELECT object_id FROM pg_temp.matrix_fixtures WHERE object_name='account')
            WHEN 'p_category_id' THEN (SELECT object_id FROM pg_temp.matrix_fixtures WHERE object_name='category')
            ELSE NULL END;
          IF v_object_id IS NULL THEN v_expr:='NULL::uuid'; ELSE
            v_expr:=pg_catalog.quote_literal(v_object_id::text)||'::uuid'; v_foreign_id:=true;
          END IF;
        ELSIF v_type='text' THEN
          IF v_fn.proname='create_portfolio_trade' AND v_arg='p_exit_price_per_unit_minor' THEN
            v_expr:='NULL::text';
          ELSE
          v_value:=CASE v_arg
            WHEN 'p_type' THEN 'expense' WHEN 'p_direction' THEN 'i_owe'
            WHEN 'p_currency_code' THEN 'IRT' WHEN 'p_account_type' THEN 'cash'
            WHEN 'p_category_type' THEN 'expense' WHEN 'p_category' THEN 'gold_fx'
            WHEN 'p_icon_key' THEN 'shopping-bag' WHEN 'p_color_token' THEN '--chart-2'
            WHEN 'p_charge_type' THEN 'fee' WHEN 'p_side' THEN 'buy'
            WHEN 'p_trade_status' THEN 'open' WHEN 'p_symbol' THEN 'BTC'
            WHEN 'p_market_symbol' THEN CASE WHEN v_fn.proname='set_asset_market_symbol' THEN 'nerkhsanj:gold' ELSE 'nobitex:btc-rls' END
            WHEN 'p_mark_price_source' THEN 'Nobitex' WHEN 'p_target_type' THEN 'debt'
            WHEN 'p_priority' THEN 'medium' WHEN 'p_strategy' THEN 'breakout'
            WHEN 'p_mental_state' THEN 'آرام' WHEN 'p_store' THEN 'Matrix Store'
            WHEN 'p_unit' THEN 'g' WHEN 'p_quantity' THEN '1'
            WHEN 'p_prepayment_minor' THEN CASE WHEN v_fn.proname='create_installment_plan' THEN '100' ELSE '0' END
            WHEN 'p_fee_minor' THEN '0'
            WHEN 'p_total_minor' THEN '1000'
            WHEN 'p_principal_minor' THEN '1000'
            WHEN 'p_target_amount_minor' THEN '1000'
            WHEN 'p_cost_basis_minor' THEN '100'
            WHEN 'p_opening_balance_minor' THEN '0'
            WHEN 'p_initial_value_minor' THEN '100'
            WHEN 'p_value_amount_minor' THEN '1'
            WHEN 'p_amount_minor' THEN '1'
            WHEN 'p_mark_price_per_unit_minor' THEN '100'
            WHEN 'p_exit_price_per_unit_minor' THEN '100'
            WHEN 'p_price_per_unit_minor' THEN '100'
            WHEN 'p_query' THEN 'matrix'
            WHEN 'p_idempotency_key' THEN 'phase16b_matrix_'||v_fn.proname
            WHEN 'p_void_reason' THEN 'cross-owner matrix attempt'
            WHEN 'p_archive_reason' THEN 'cross-owner matrix attempt'
            WHEN 'p_cancel_reason' THEN 'cross-owner matrix attempt'
            WHEN 'p_reason' THEN 'cross-owner matrix attempt'
            WHEN 'p_display_name' THEN 'Matrix B'
            ELSE 'Matrix fixture' END;
          v_expr:=pg_catalog.quote_literal(v_value);
          END IF;
        ELSIF v_type='date' THEN
          v_expr:=CASE v_arg
            WHEN 'p_from_date' THEN '(CURRENT_DATE-30)'
            WHEN 'p_to_date' THEN '(CURRENT_DATE+30)'
            WHEN 'p_due_date' THEN '(CURRENT_DATE+30)'
            WHEN 'p_first_due_date' THEN '(CURRENT_DATE+3)'
            WHEN 'p_opened_on' THEN '(CURRENT_DATE-1)'
            ELSE 'CURRENT_DATE' END;
        ELSIF v_type='integer' THEN
          v_expr:=CASE v_arg WHEN 'p_reminder_days' THEN '3' WHEN 'p_rate_basis_points' THEN '0'
            WHEN 'p_limit' THEN '50' ELSE '1' END;
        ELSIF v_type='boolean' THEN
          v_expr:=CASE WHEN v_arg IN ('p_include_archived','p_include_voided','p_is_pinned','p_unread_only') THEN 'false' ELSE 'false' END;
        ELSIF v_type='jsonb' THEN
          v_expr:=CASE WHEN v_arg='p_month_ranges' THEN
            pg_catalog.quote_literal(v_monthly::text)||'::jsonb'
            WHEN v_fn.proname='create_installment_plan' THEN
            'pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(''sequence_no'',1,''due_date'',(CURRENT_DATE+3)::text,''amount_minor'',''900''))'
            ELSE 'pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(''sequence_no'',1,''due_date'',(CURRENT_DATE+3)::text,''amount_minor'',''1000''))' END;
        ELSIF v_type='timestamp with time zone' THEN
          v_expr:='pg_catalog.statement_timestamp()';
        ELSIF v_type='bigint' THEN
          v_expr:='1::bigint';
        ELSE
          RAISE EXCEPTION 'unhandled RPC argument type % for %.%',v_type,v_fn.proname,v_arg;
        END IF;
        v_args:=v_args||CASE WHEN v_i=1 THEN '' ELSE ',' END||v_expr;
      END LOOP;
    END IF;

    v_result:=NULL; v_error:=NULL; v_sqlstate:=NULL;
    BEGIN
      IF v_fn.proretset THEN
        v_sql:=pg_catalog.format('SELECT COALESCE(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(r)),''[]''::jsonb)::text FROM public.%I(%s) AS r',v_fn.proname,v_args);
      ELSE
        v_sql:=pg_catalog.format('SELECT COALESCE(pg_catalog.to_jsonb(public.%I(%s))::text,''null'')',v_fn.proname,v_args);
      END IF;
      EXECUTE v_sql INTO v_result;
      -- create_note may defer its owner-composite FK until transaction end;
      -- force only that target constraint while the caller's savepoint is active.
      IF v_fn.proname='create_note' AND v_foreign_id THEN
        SET CONSTRAINTS public.notes_debt_owner_fk IMMEDIATE;
        SET CONSTRAINTS public.notes_debt_owner_fk DEFERRED;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      v_sqlstate:=SQLSTATE; v_error:=SQLERRM;
    END;

    IF v_foreign_id AND v_error IS NULL THEN
      RAISE EXCEPTION 'RPC % accepted a foreign owner-A identifier',v_fn.proname;
    END IF;
    IF v_result IS NOT NULL AND EXISTS (
      SELECT 1 FROM pg_temp.matrix_fixtures f WHERE pg_catalog.strpos(v_result,f.object_id::text)>0
    ) THEN
      RAISE EXCEPTION 'RPC % returned an owner-A fixture identifier: %',v_fn.proname,v_result;
    END IF;

    INSERT INTO pg_temp.matrix_rpc_results VALUES(
      v_fn.proname,
      CASE WHEN v_error IS NULL THEN 'PASS_NO_OWNER_A_ID_RETURNED'
           WHEN v_foreign_id AND (v_error LIKE '%NOT_FOUND%' OR (v_sqlstate='23503' AND v_error LIKE '%_owner_fk%')) THEN 'PASS_REJECTED_FOREIGN_REFERENCE'
           ELSE 'INCONCLUSIVE' END,
      CASE WHEN v_error IS NULL THEN 'returned without A fixture ids'
           ELSE 'sqlstate='||v_sqlstate||'; error='||v_error END);
    v_rpc_count:=v_rpc_count+1;
  END LOOP;

  IF v_rpc_count<>63 THEN RAISE EXCEPTION 'expected 63 non-delete RPCs in dynamic loop, got %',v_rpc_count; END IF;
  IF EXISTS(SELECT 1 FROM pg_temp.matrix_rpc_results WHERE outcome='INCONCLUSIVE') THEN
    RAISE EXCEPTION 'RPC matrix contains inconclusive per-object results';
  END IF;
  IF public.get_notification_unread_count()<>0 THEN RAISE EXCEPTION 'owner B received owner A unread notification count'; END IF;
  IF EXISTS (SELECT 1 FROM public.get_account_balances() WHERE account_id IN
      (SELECT object_id FROM pg_temp.matrix_fixtures WHERE object_name LIKE 'account%')) THEN
    RAISE EXCEPTION 'owner B account balances include owner A accounts';
  END IF;

  BEGIN
    PERFORM public.delete_my_account();
    INSERT INTO pg_temp.matrix_rpc_results VALUES('delete_my_account','PASS_CALLER_ONLY_DELETE','synthetic caller deleted; transaction will roll back');
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'delete_my_account failed for owner B: %',SQLERRM;
  END;
END;
$$;
RESET ROLE;

DO $$
DECLARE v_table record; v_user_a uuid:='1616b200-0000-4000-8000-000000000001'; v_current jsonb; v_count integer;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM auth.users WHERE id=v_user_a) THEN RAISE EXCEPTION 'owner A Auth row was deleted'; END IF;
  IF EXISTS(SELECT 1 FROM auth.users WHERE id='1616b200-0000-4000-8000-000000000002') THEN RAISE EXCEPTION 'delete_my_account left owner B Auth row'; END IF;
  FOR v_table IN SELECT table_name,rows FROM pg_temp.matrix_snapshots ORDER BY table_name LOOP
    EXECUTE pg_catalog.format(
      'SELECT COALESCE(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) ORDER BY pg_catalog.to_jsonb(t)::text), ''[]''::jsonb) FROM public.%I t WHERE user_id=$1',
      v_table.table_name) INTO v_current USING v_user_a;
    IF v_current IS DISTINCT FROM v_table.rows THEN RAISE EXCEPTION 'RPC matrix changed owner A rows in public.%',v_table.table_name; END IF;
    UPDATE pg_temp.matrix_table_results SET unchanged='PASS_A_ROWS_UNCHANGED' WHERE table_name=v_table.table_name;
  END LOOP;
  SELECT count(*) INTO v_count FROM pg_temp.matrix_snapshots;
  IF v_count<>19 THEN RAISE EXCEPTION 'expected 19 user-owned public tables, got %',v_count; END IF;
  SELECT count(*) INTO v_count FROM pg_temp.matrix_rpc_results;
  IF v_count<>64 THEN RAISE EXCEPTION 'expected all 64 authenticated RPCs, got %',v_count; END IF;
  IF EXISTS(SELECT 1 FROM pg_temp.matrix_table_results WHERE direct_read IS NULL OR unchanged IS NULL) THEN
    RAISE EXCEPTION 'incomplete per-table matrix results';
  END IF;
END;
$$;

SELECT object_type,object_name,result
FROM (
  SELECT 'RPC'::text AS object_type,rpc_name AS object_name,outcome||' ['||detail||']' AS result
  FROM pg_temp.matrix_rpc_results
  UNION ALL
  SELECT 'TABLE',table_name,'direct='||direct_read||'; owner-A='||unchanged
  FROM pg_temp.matrix_table_results
) AS report
ORDER BY object_type,object_name;
ROLLBACK;
