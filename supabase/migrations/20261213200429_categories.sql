-- Categories are owned by each user; default_key makes provisioning retry-safe.
CREATE TABLE public.categories (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (pg_catalog.length(pg_catalog.btrim(name)) BETWEEN 1 AND 80),
  category_type text NOT NULL CHECK (category_type IN ('income','expense')),
  icon_key text NOT NULL CHECK (icon_key IN
    ('briefcase','sparkles','coins','shopping-bag','home','car','heart','coffee','credit-card')),
  color_token text NOT NULL CHECK (color_token IN
    ('--chart-1','--chart-2','--chart-3','--chart-4','--chart-5','--chart-6')),
  default_key text NULL CHECK (default_key IS NULL OR default_key IN
    ('salary','freelance','investment-income','groceries','housing','transport','health','leisure','installment')),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT categories_owner_id_uq UNIQUE (user_id,id),
  CONSTRAINT categories_owner_id_type_uq UNIQUE (user_id,id,category_type),
  CONSTRAINT categories_owner_default_key_uq UNIQUE (user_id,default_key)
);
CREATE INDEX categories_user_type_name_idx
  ON public.categories(user_id,category_type,name);
CREATE TRIGGER categories_touch_updated_at
  BEFORE UPDATE ON public.categories
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.categories FROM PUBLIC, anon, authenticated;
