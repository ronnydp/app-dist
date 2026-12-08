-- Antes de ejecutar, inspeccionar las tablas y políticas existentes:
-- SELECT table_schema, table_name FROM information_schema.tables
-- WHERE table_schema = 'public' AND (
--   table_name ILIKE '%version%' OR table_name ILIKE '%release%'
-- );
-- Si existe una estructura equivalente, revisarla y adaptarla manualmente.

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.app_versions') IS NOT NULL THEN
    RAISE EXCEPTION 'public.app_versions ya existe; revisar su estructura y políticas antes de continuar';
  END IF;
END $$;

CREATE TABLE public.app_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version text NOT NULL CHECK (length(trim(version)) > 0),
  release_notes text NOT NULL CHECK (length(trim(release_notes)) > 0),
  channel text NOT NULL CHECK (length(trim(channel)) > 0),
  is_active boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX app_versions_one_active_per_channel
  ON public.app_versions (channel) WHERE is_active;

ALTER TABLE public.app_versions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.app_versions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.app_versions TO authenticated;

CREATE POLICY "Usuarios autenticados consultan versiones publicadas"
  ON public.app_versions FOR SELECT TO authenticated
  USING (is_active);

COMMIT;
