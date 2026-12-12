ALTER TABLE public.budget_history
  ADD COLUMN period_type text CHECK (period_type IS NULL OR period_type IN ('month', 'custom_days')),
  ADD COLUMN duration_days integer CHECK (duration_days IS NULL OR duration_days BETWEEN 1 AND 365);

CREATE OR REPLACE FUNCTION public.pws_sync_apply_budget_duration(
  p_sync_id uuid,
  p_base_revision bigint,
  p_period_type text,
  p_duration_days integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_record jsonb;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication is required.' USING ERRCODE = '42501';
  END IF;
  IF p_sync_id IS NULL OR p_base_revision IS NULL THEN
    RAISE EXCEPTION 'A sync ID and base revision are required.' USING ERRCODE = '22023';
  END IF;
  IF p_period_type IS NULL OR p_period_type NOT IN ('month', 'custom_days') THEN
    RAISE EXCEPTION 'Invalid budget period type.' USING ERRCODE = '22023';
  END IF;
  IF p_duration_days IS NOT NULL AND p_duration_days NOT BETWEEN 1 AND 365 THEN
    RAISE EXCEPTION 'Budget duration must be between 1 and 365 days.' USING ERRCODE = '22023';
  END IF;
  IF p_period_type = 'custom_days' AND p_duration_days IS NULL THEN
    RAISE EXCEPTION 'A custom budget period requires a duration.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.budget_history AS t
    SET period_type = p_period_type,
        duration_days = p_duration_days,
        revision = t.revision + 1
    WHERE t.user_id = v_user_id
      AND t.sync_id = p_sync_id
      AND t.revision = p_base_revision
      AND t.deleted_at IS NULL
    RETURNING pg_catalog.to_jsonb(t) INTO v_record;

  IF v_record IS NOT NULL THEN
    RETURN pg_catalog.jsonb_build_object('status', 'applied', 'record', v_record);
  END IF;

  SELECT pg_catalog.to_jsonb(t)
    INTO v_record
    FROM public.budget_history AS t
    WHERE t.user_id = v_user_id
      AND t.sync_id = p_sync_id
      AND t.revision = p_base_revision + 1
      AND t.deleted_at IS NULL
      AND t.period_type = p_period_type
      AND t.duration_days IS NOT DISTINCT FROM p_duration_days;
  IF v_record IS NOT NULL THEN
    RETURN pg_catalog.jsonb_build_object('status', 'applied', 'record', v_record);
  END IF;

  SELECT pg_catalog.to_jsonb(t)
    INTO v_record
    FROM public.budget_history AS t
    WHERE t.user_id = v_user_id
      AND t.sync_id = p_sync_id
      AND t.deleted_at IS NULL;
  IF v_record IS NULL THEN
    RAISE EXCEPTION 'Budget history record was not found for the signed-in user.'
      USING ERRCODE = 'P0002';
  END IF;
  RETURN pg_catalog.jsonb_build_object('status', 'conflict', 'record', v_record);
END;
$$;

REVOKE ALL ON FUNCTION public.pws_sync_apply_budget_duration(uuid, bigint, text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pws_sync_apply_budget_duration(uuid, bigint, text, integer) TO authenticated;