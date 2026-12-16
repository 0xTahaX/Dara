-- Asset cost/value amounts and valuation idempotency internals are RPC-only reads.
REVOKE SELECT(cost_basis_amount_minor)
  ON public.assets FROM PUBLIC,anon,authenticated,service_role;
REVOKE SELECT(value_amount_minor,idempotency_key,creation_order)
  ON public.asset_valuations FROM PUBLIC,anon,authenticated,service_role;
