-- Installment rows are owner-readable only; amounts are exposed as RPC TEXT, not raw numeric.
CREATE POLICY installment_plans_select_owner ON public.installment_plans
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY installments_select_owner ON public.installments
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY installment_payments_select_owner ON public.installment_payments
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

GRANT SELECT (
  id,user_id,title,store,note,currency_code,installment_count,interval_months,
  first_due_date,cancelled_at,cancel_reason,created_at,updated_at
) ON TABLE public.installment_plans TO authenticated;
GRANT SELECT (
  id,user_id,plan_id,sequence_no,due_date,currency_code,created_at,updated_at
) ON TABLE public.installments TO authenticated;
GRANT SELECT (
  id,user_id,plan_id,installment_id,kind,paid_on,currency_code,account_id,
  transaction_id,status,voided_at,void_reason,created_at
) ON TABLE public.installment_payments TO authenticated;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON TABLE public.installment_plans,public.installments,public.installment_payments
  FROM PUBLIC, anon, authenticated, service_role;
