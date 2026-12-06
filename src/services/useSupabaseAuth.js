import { useCallback, useEffect, useState } from 'react';
import { supabaseClient, supabaseConfiguration } from './supabaseClient';
import { setActiveAuthUserSnapshot } from './financeSyncQueue';

const initialSessionState = {
  session: null,
  user: null,
  loading: true,
  event: null,
  error: null
};

export function formatAuthErrorMessage(error) {
  const code = String(error?.code || '').toLowerCase();
  const raw = String(error?.message || '');
  const normalized = raw.toLowerCase();

  if (
    code === 'over_email_send_rate_limit' ||
    error?.status === 429 ||
    normalized.includes('rate limit')
  ) {
    return 'Email link limit reached on the built-in mailer (2/hour). Switch to Email & Password for instant sign-up/sign-in, or configure custom SMTP in Supabase.';
  }
  if (normalized.includes('error sending') || normalized.includes('smtp') || error?.status >= 500) {
    return 'Email delivery failed on the default server. Switch to Email & Password for instant account creation without waiting for an email.';
  }
  if (code === 'email_not_confirmed' || normalized.includes('email not confirmed')) {
    return 'This email is awaiting confirmation. Use Verification link or confirm the account in Supabase Auth.';
  }
  return raw || 'The authentication request failed. Check your connection and try again.';
}

export async function enableCloudSyncForAccount(sync, userId) {
  if (!sync || !userId) return;
  if (sync.status?.ownerUserId && sync.status.ownerUserId !== userId) return;
  try {
    if (!sync.syncEnabled && sync.setSyncEnabled) {
      await sync.setSyncEnabled(true);
    }
    if (sync.confirmInitialSync) {
      await sync.confirmInitialSync(userId);
    }
  } catch {
    // Cloud account stays connected even if immediate merge retries later.
  }
}

export function observeAuthSession(client, onStateChange) {
  let active = true;
  let authEventVersion = 0;
  const { data: { subscription } } = client.auth.onAuthStateChange((event, session) => {
    authEventVersion += 1;
    if (!active) return;
    onStateChange({
      session: session || null,
      user: session?.user || null,
      loading: false,
      event,
      error: null
    });
  });
  const initialVersion = authEventVersion;

  Promise.resolve()
    .then(() => client.auth.getSession())
    .then(({ data, error }) => {
      if (!active || authEventVersion !== initialVersion) return;
      onStateChange({
        session: data?.session || null,
        user: data?.session?.user || null,
        loading: false,
        event: 'SESSION_RESTORED',
        error: error || null
      });
    })
    .catch((error) => {
      if (!active || authEventVersion !== initialVersion) return;
      onStateChange({
        session: null,
        user: null,
        loading: false,
        event: 'SESSION_RESTORE_FAILED',
        error
      });
    });

  return () => {
    active = false;
    subscription?.unsubscribe();
  };
}

export function useSupabaseAuth(client = supabaseClient, configuration = supabaseConfiguration) {
  const [sessionState, setSessionState] = useState(() => ({
    ...initialSessionState,
    loading: Boolean(client)
  }));
  const [actionState, setActionState] = useState({ loading: false, message: '', error: '' });

  useEffect(() => {
    if (!client) {
      setActiveAuthUserSnapshot(null);
      setSessionState({ ...initialSessionState, loading: false });
      return undefined;
    }
    setActiveAuthUserSnapshot(null);
    setSessionState({ ...initialSessionState, loading: true });
    const stopObserving = observeAuthSession(client, (nextState) => {
      setActiveAuthUserSnapshot(nextState.user?.id || null);
      setSessionState(nextState);
    });
    return () => {
      stopObserving();
      setActiveAuthUserSnapshot(null);
    };
  }, [client]);

  const runAuthAction = useCallback(async (operation, successMessage) => {
    if (!client) {
      const error = new Error(configuration.error || 'Supabase is not configured.');
      setActionState({ loading: false, message: '', error: error.message });
      return { data: null, error };
    }

    setActionState({ loading: true, message: '', error: '' });
    try {
      const { data, error } = await operation();
      if (error) throw error;
      const message = typeof successMessage === 'function' ? successMessage(data) : successMessage;
      setActionState({ loading: false, message, error: '' });
      return { data, error: null };
    } catch (error) {
      const message = formatAuthErrorMessage(error);
      setActionState({ loading: false, message: '', error: message });
      return { data: null, error };
    }
  }, [client, configuration.error]);

const signUp = useCallback((email, password) => runAuthAction(
  () => client.auth.signUp({
    email: email.trim(),
    password,
    options: {
      emailRedirectTo: window.location.origin
    }
  }),
  (data) => data?.session
    ? 'Account created and signed in. Local finance data remains on this device.'
    : `Account created. Check ${email.trim()} for a confirmation email before signing in.`
), [client, runAuthAction]);

  const signIn = useCallback((email, password) => runAuthAction(
    () => client.auth.signInWithPassword({ email: email.trim(), password }),
    'Signed in. Review the sync preview before any finance records are transferred.'
  ), [client, runAuthAction]);

  const sendEmailVerificationLink = useCallback((email) => runAuthAction(
    () => client.auth.signInWithOtp({
      email: email.trim(),
      options: {
        emailRedirectTo: window.location.origin,
        shouldCreateUser: true
      }
    }),
    `Verification link sent to ${email.trim()}. Open it to connect your account.`
  ), [client, runAuthAction]);

  const signOut = useCallback(() => runAuthAction(
    () => client.auth.signOut(),
    'Signed out. Your local finance data remains available on this device.'
  ), [client, runAuthAction]);

  return {
    ...sessionState,
    isConfigured: Boolean(client),
    configurationError: configuration.error,
    actionLoading: actionState.loading,
    message: actionState.message,
    actionError: actionState.error,
    signUp,
    signIn,
    sendEmailVerificationLink,
    signOut
  };
}
