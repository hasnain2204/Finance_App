-- Extend public.preferences and pws_sync_apply to synchronize theme, default selections,
-- and list ordering across devices.

ALTER TABLE public.preferences
  ADD COLUMN IF NOT EXISTS theme text CHECK (theme IS NULL OR theme IN ('light', 'dark', 'system')),
  ADD COLUMN IF NOT EXISTS default_category_id text,
  ADD COLUMN IF NOT EXISTS default_payment_method_id text,
  ADD COLUMN IF NOT EXISTS default_budget_type_id text,
  ADD COLUMN IF NOT EXISTS ui_settings jsonb;

CREATE OR REPLACE FUNCTION public.pws_sync_apply(
  p_collection text,
  p_operation text,
  p_sync_id uuid,
  p_idempotency_key uuid,
  p_base_revision bigint,
  p_payload jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_table text;
  v_revision bigint;
  v_record jsonb;
  v_result jsonb;
  v_request_hash text;
  v_saved_hash text;
  v_saved_response jsonb;
  v_payload jsonb := COALESCE(p_payload, '{}'::jsonb);
  v_now timestamptz;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication is required.' USING ERRCODE = '42501';
  END IF;
  IF p_sync_id IS NULL OR p_idempotency_key IS NULL OR p_operation NOT IN ('upsert', 'delete') THEN
    RAISE EXCEPTION 'Invalid sync operation.' USING ERRCODE = '22023';
  END IF;

  v_table := CASE p_collection
    WHEN 'categories' THEN 'categories'
    WHEN 'paymentMethods' THEN 'payment_methods'
    WHEN 'transactions' THEN 'transactions'
    WHEN 'budgets' THEN 'budgets'
    WHEN 'budgetHistory' THEN 'budget_history'
    WHEN 'preferences' THEN 'preferences'
    ELSE NULL
  END;
  IF v_table IS NULL THEN
    RAISE EXCEPTION 'Unsupported sync collection.' USING ERRCODE = '22023';
  END IF;
  IF p_collection = 'budgets' AND (v_payload ->> 'month' = 'all') THEN
    RAISE EXCEPTION 'The derived cumulative budget cannot be synchronized.' USING ERRCODE = '22023';
  END IF;
  IF p_operation = 'upsert' AND p_collection IN ('transactions', 'budgets')
     AND COALESCE(v_payload ->> 'amount_paisa', '') !~ '^[0-9]+$' THEN
    RAISE EXCEPTION 'Money values must be supplied as integer paisa.' USING ERRCODE = '22023';
  END IF;
  IF p_operation = 'upsert' AND p_collection = 'budgetHistory' AND (
    ((v_payload ->> 'previous_amount_paisa') IS NOT NULL AND (v_payload ->> 'previous_amount_paisa') !~ '^[0-9]+$') OR
    ((v_payload ->> 'amount_paisa') IS NOT NULL AND (v_payload ->> 'amount_paisa') !~ '^[0-9]+$')
  ) THEN
    RAISE EXCEPTION 'Budget history money values must be integer paisa.' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_user_id::text || ':' || p_idempotency_key::text, 0)
  );
  v_request_hash := pg_catalog.md5(
    p_collection || ':' || p_operation || ':' || p_sync_id::text || ':' ||
    COALESCE(p_base_revision::text, 'null') || ':' || v_payload::text
  );
  SELECT request_hash, response
    INTO v_saved_hash, v_saved_response
    FROM private.finance_sync_operations
    WHERE user_id = v_user_id AND idempotency_key = p_idempotency_key;
  IF FOUND THEN
    IF v_saved_hash <> v_request_hash THEN
      RAISE EXCEPTION 'An idempotency key was reused with a different request.' USING ERRCODE = '22023';
    END IF;
    RETURN v_saved_response;
  END IF;

  EXECUTE pg_catalog.format(
    'SELECT pg_catalog.to_jsonb(t), t.revision FROM public.%I AS t WHERE t.user_id = $1 AND t.sync_id = $2 FOR UPDATE',
    v_table
  ) INTO v_record, v_revision USING v_user_id, p_sync_id;

  IF v_record IS NOT NULL THEN
    IF p_base_revision IS NULL OR p_base_revision <> v_revision THEN
      v_result := pg_catalog.jsonb_build_object('status', 'conflict', 'record', v_record);
    ELSIF p_operation = 'delete' THEN
      EXECUTE pg_catalog.format(
        'UPDATE public.%I AS t SET deleted_at = pg_catalog.clock_timestamp(), revision = t.revision + 1 WHERE t.user_id = $1 AND t.sync_id = $2 RETURNING pg_catalog.to_jsonb(t)',
        v_table
      ) INTO v_record USING v_user_id, p_sync_id;
      v_result := pg_catalog.jsonb_build_object('status', 'applied', 'record', v_record);
    ELSE
      IF p_collection = 'categories' THEN
        UPDATE public.categories AS t
          SET name = v_payload ->> 'name', type = v_payload ->> 'type', deleted_at = NULL, revision = t.revision + 1
          WHERE t.user_id = v_user_id AND t.sync_id = p_sync_id RETURNING pg_catalog.to_jsonb(t) INTO v_record;
      ELSIF p_collection = 'paymentMethods' THEN
        UPDATE public.payment_methods AS t
          SET name = v_payload ->> 'name', deleted_at = NULL, revision = t.revision + 1
          WHERE t.user_id = v_user_id AND t.sync_id = p_sync_id RETURNING pg_catalog.to_jsonb(t) INTO v_record;
      ELSIF p_collection = 'transactions' THEN
        UPDATE public.transactions AS t SET
          title = v_payload ->> 'title', amount_paisa = (v_payload ->> 'amount_paisa')::bigint,
          type = v_payload ->> 'type', category_sync_id = (v_payload ->> 'category_sync_id')::uuid,
          payment_method_sync_id = (v_payload ->> 'payment_method_sync_id')::uuid,
          date = (v_payload ->> 'date')::date, notes = COALESCE(v_payload ->> 'notes', ''),
          deleted_at = NULL, revision = t.revision + 1
          WHERE t.user_id = v_user_id AND t.sync_id = p_sync_id RETURNING pg_catalog.to_jsonb(t) INTO v_record;
      ELSIF p_collection = 'budgets' THEN
        BEGIN
          UPDATE public.budgets AS t SET
            month = v_payload ->> 'month', category_sync_id = NULLIF(v_payload ->> 'category_sync_id', '')::uuid,
            amount_paisa = (v_payload ->> 'amount_paisa')::bigint,
            deleted_at = NULL, revision = t.revision + 1
            WHERE t.user_id = v_user_id AND t.sync_id = p_sync_id RETURNING pg_catalog.to_jsonb(t) INTO v_record;
        EXCEPTION WHEN unique_violation THEN
          SELECT pg_catalog.to_jsonb(t), t.revision INTO v_record, v_revision
            FROM public.budgets AS t
            WHERE t.user_id = v_user_id AND (
              t.sync_id = p_sync_id OR (
                t.sync_id <> p_sync_id AND t.deleted_at IS NULL AND t.month = v_payload ->> 'month'
                AND t.category_sync_id IS NOT DISTINCT FROM NULLIF(v_payload ->> 'category_sync_id', '')::uuid
              )
            );
          IF v_record IS NULL THEN RAISE; END IF;
          v_result := pg_catalog.jsonb_build_object('status', 'conflict', 'record', v_record);
        END;
      ELSIF p_collection = 'budgetHistory' THEN
        UPDATE public.budget_history AS t SET
          month = v_payload ->> 'month', category_sync_id = NULLIF(v_payload ->> 'category_sync_id', '')::uuid,
          date = (v_payload ->> 'date')::date,
          previous_amount_paisa = NULLIF(v_payload ->> 'previous_amount_paisa', '')::bigint,
          amount_paisa = NULLIF(v_payload ->> 'amount_paisa', '')::bigint,
          description = COALESCE(v_payload ->> 'description', ''), budget_category = v_payload ->> 'budget_category',
          entry_type = v_payload ->> 'entry_type', deleted_at = NULL, revision = t.revision + 1
          WHERE t.user_id = v_user_id AND t.sync_id = p_sync_id RETURNING pg_catalog.to_jsonb(t) INTO v_record;
      ELSE
        UPDATE public.preferences AS t SET
          currency = v_payload ->> 'currency',
          light_mode = NULLIF(v_payload ->> 'light_mode', '')::boolean,
          theme = v_payload ->> 'theme',
          name = v_payload ->> 'name',
          onboarding_completed = NULLIF(v_payload ->> 'onboarding_completed', '')::boolean,
          date_format = v_payload ->> 'date_format',
          notifications_enabled = NULLIF(v_payload ->> 'notifications_enabled', '')::boolean,
          default_category_id = v_payload ->> 'default_category_id',
          default_payment_method_id = v_payload ->> 'default_payment_method_id',
          default_budget_type_id = v_payload ->> 'default_budget_type_id',
          ui_settings = v_payload -> 'ui_settings',
          deleted_at = NULL, revision = t.revision + 1
          WHERE t.user_id = v_user_id AND t.sync_id = p_sync_id RETURNING pg_catalog.to_jsonb(t) INTO v_record;
      END IF;
      IF v_result IS NULL THEN
        v_result := pg_catalog.jsonb_build_object('status', 'applied', 'record', v_record);
      END IF;
    END IF;
  ELSIF p_operation = 'delete' AND COALESCE(p_base_revision, 0) = 0 THEN
    v_now := pg_catalog.clock_timestamp();
    v_result := pg_catalog.jsonb_build_object('status', 'applied', 'record', pg_catalog.jsonb_build_object(
      'user_id', v_user_id, 'sync_id', p_sync_id, 'revision', 0, 'updated_at', v_now, 'deleted_at', v_now
    ));
  ELSIF p_operation = 'upsert' AND COALESCE(p_base_revision, 0) = 0 THEN
    IF p_collection = 'categories' THEN
      INSERT INTO public.categories AS inserted (user_id, sync_id, name, type)
        VALUES (v_user_id, p_sync_id, v_payload ->> 'name', v_payload ->> 'type')
        RETURNING pg_catalog.to_jsonb(inserted) INTO v_record;
    ELSIF p_collection = 'paymentMethods' THEN
      INSERT INTO public.payment_methods AS inserted (user_id, sync_id, name)
        VALUES (v_user_id, p_sync_id, v_payload ->> 'name')
        RETURNING pg_catalog.to_jsonb(inserted) INTO v_record;
    ELSIF p_collection = 'transactions' THEN
      INSERT INTO public.transactions AS inserted (user_id, sync_id, title, amount_paisa, type, category_sync_id, payment_method_sync_id, date, notes)
        VALUES (v_user_id, p_sync_id, v_payload ->> 'title', (v_payload ->> 'amount_paisa')::bigint,
          v_payload ->> 'type', (v_payload ->> 'category_sync_id')::uuid,
          (v_payload ->> 'payment_method_sync_id')::uuid, (v_payload ->> 'date')::date, COALESCE(v_payload ->> 'notes', ''))
        RETURNING pg_catalog.to_jsonb(inserted) INTO v_record;
    ELSIF p_collection = 'budgets' THEN
      BEGIN
        INSERT INTO public.budgets AS inserted (user_id, sync_id, month, category_sync_id, amount_paisa)
          VALUES (v_user_id, p_sync_id, v_payload ->> 'month', NULLIF(v_payload ->> 'category_sync_id', '')::uuid,
            (v_payload ->> 'amount_paisa')::bigint)
          RETURNING pg_catalog.to_jsonb(inserted) INTO v_record;
      EXCEPTION WHEN unique_violation THEN
        SELECT pg_catalog.to_jsonb(t), t.revision INTO v_record, v_revision
          FROM public.budgets AS t
          WHERE t.user_id = v_user_id AND (
            t.sync_id = p_sync_id OR (
              t.sync_id <> p_sync_id AND t.deleted_at IS NULL AND t.month = v_payload ->> 'month'
              AND t.category_sync_id IS NOT DISTINCT FROM NULLIF(v_payload ->> 'category_sync_id', '')::uuid
            )
          );
        IF v_record IS NULL THEN RAISE; END IF;
        v_result := pg_catalog.jsonb_build_object('status', 'conflict', 'record', v_record);
      END;
    ELSIF p_collection = 'budgetHistory' THEN
      INSERT INTO public.budget_history AS inserted (user_id, sync_id, month, category_sync_id, date, previous_amount_paisa, amount_paisa, description, budget_category, entry_type)
        VALUES (v_user_id, p_sync_id, v_payload ->> 'month', NULLIF(v_payload ->> 'category_sync_id', '')::uuid,
          (v_payload ->> 'date')::date, NULLIF(v_payload ->> 'previous_amount_paisa', '')::bigint,
          NULLIF(v_payload ->> 'amount_paisa', '')::bigint, COALESCE(v_payload ->> 'description', ''),
          v_payload ->> 'budget_category', v_payload ->> 'entry_type')
        RETURNING pg_catalog.to_jsonb(inserted) INTO v_record;
    ELSE
      BEGIN
        INSERT INTO public.preferences AS inserted (
          user_id, sync_id, currency, light_mode, theme, name, onboarding_completed,
          date_format, notifications_enabled, default_category_id, default_payment_method_id,
          default_budget_type_id, ui_settings
        )
          VALUES (
            v_user_id, p_sync_id, v_payload ->> 'currency',
            NULLIF(v_payload ->> 'light_mode', '')::boolean,
            v_payload ->> 'theme',
            v_payload ->> 'name',
            NULLIF(v_payload ->> 'onboarding_completed', '')::boolean,
            v_payload ->> 'date_format',
            NULLIF(v_payload ->> 'notifications_enabled', '')::boolean,
            v_payload ->> 'default_category_id',
            v_payload ->> 'default_payment_method_id',
            v_payload ->> 'default_budget_type_id',
            v_payload -> 'ui_settings'
          )
          RETURNING pg_catalog.to_jsonb(inserted) INTO v_record;
      EXCEPTION WHEN unique_violation THEN
        SELECT pg_catalog.to_jsonb(t), t.revision INTO v_record, v_revision
          FROM public.preferences AS t
          WHERE t.user_id = v_user_id AND t.deleted_at IS NULL;
        IF v_record IS NULL THEN RAISE; END IF;
        v_result := pg_catalog.jsonb_build_object('status', 'conflict', 'record', v_record);
      END;
    END IF;
    IF v_result IS NULL THEN
      v_result := pg_catalog.jsonb_build_object('status', 'applied', 'record', v_record);
    END IF;
  ELSE
    v_result := pg_catalog.jsonb_build_object(
      'status', 'conflict',
      'record', pg_catalog.jsonb_build_object('user_id', v_user_id, 'sync_id', p_sync_id, 'revision', 0, 'deleted_at', pg_catalog.clock_timestamp())
    );
  END IF;

  INSERT INTO private.finance_sync_operations (user_id, idempotency_key, request_hash, response)
    VALUES (v_user_id, p_idempotency_key, v_request_hash, v_result);
  RETURN v_result;
END;
$$;
