-- One private profile row is provisioned for each Supabase Auth user.
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NULL CHECK (display_name IS NULL OR pg_catalog.length(display_name) <= 120),
  avatar_url text NULL CHECK (avatar_url IS NULL OR pg_catalog.length(avatar_url) <= 2048),
  locale text NOT NULL DEFAULT 'fa-IR',
  timezone text NOT NULL DEFAULT 'Asia/Tehran',
  base_currency_code text NOT NULL DEFAULT 'IRT'
    CHECK (base_currency_code IN ('IRT','USD','EUR','AED','USDT','BTC','ETH')),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);
CREATE TRIGGER profiles_touch_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.profiles FROM PUBLIC, anon, authenticated;
