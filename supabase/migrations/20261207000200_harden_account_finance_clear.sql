-- Remove the earlier no-argument entry point, then require a client-expected
-- account ID that must match the authenticated JWT identity.
DROP FUNCTION IF EXISTS public.pws_clear_finance_data();

CREATE OR REPLACE FUNCTION public.pws_clear_finance_data(p_expected_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_transactions bigint;
  v_budget_history bigint;
  v_budgets bigint;
  v_categories bigint;
  v_payment_methods bigint;
  v_preferences bigint;
  v_sync_operations bigint;
BEGIN
  IF v_user_id IS NULL OR p_expected_user_id IS DISTINCT FROM v_user_id THEN
    RAISE EXCEPTION 'Authentication is required and must match the expected account.' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.transactions WHERE user_id = v_user_id;
  GET DIAGNOSTICS v_transactions = ROW_COUNT;
  DELETE FROM public.budget_history WHERE user_id = v_user_id;
  GET DIAGNOSTICS v_budget_history = ROW_COUNT;
  DELETE FROM public.budgets WHERE user_id = v_user_id;
  GET DIAGNOSTICS v_budgets = ROW_COUNT;
  DELETE FROM public.categories WHERE user_id = v_user_id;
  GET DIAGNOSTICS v_categories = ROW_COUNT;
  DELETE FROM public.payment_methods WHERE user_id = v_user_id;
  GET DIAGNOSTICS v_payment_methods = ROW_COUNT;
  DELETE FROM public.preferences WHERE user_id = v_user_id;
  GET DIAGNOSTICS v_preferences = ROW_COUNT;
  DELETE FROM private.finance_sync_operations WHERE user_id = v_user_id;
  GET DIAGNOSTICS v_sync_operations = ROW_COUNT;

  RETURN pg_catalog.jsonb_build_object(
    'transactions', v_transactions,
    'budgetHistory', v_budget_history,
    'budgets', v_budgets,
    'categories', v_categories,
    'paymentMethods', v_payment_methods,
    'preferences', v_preferences,
    'syncOperations', v_sync_operations
  );
END;
$$;

REVOKE ALL ON FUNCTION public.pws_clear_finance_data(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pws_clear_finance_data(uuid) TO authenticated;

COMMENT ON FUNCTION public.pws_clear_finance_data(uuid) IS
  'Permanently clears finance rows and the private sync ledger only when the expected user matches auth.uid(); does not delete the Auth account.';
