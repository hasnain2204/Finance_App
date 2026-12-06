-- Expand preferences.currency constraint to support all 15 app currencies
-- instead of rejecting non-PKR values during Cloud Sync.

ALTER TABLE public.preferences
  DROP CONSTRAINT IF EXISTS preferences_currency_check;

ALTER TABLE public.preferences
  ADD CONSTRAINT preferences_currency_check
  CHECK (
    currency IS NULL OR currency IN (
      'PKR', 'INR', 'USD', 'EUR', 'GBP', 'AED', 'SAR',
      'BDT', 'JPY', 'CNY', 'MYR', 'IDR', 'TRY', 'CAD', 'AUD'
    )
  );
