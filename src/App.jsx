import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ChartNoAxesCombined,
  Ellipsis,
  House,
  Lightbulb,
  WalletCards
} from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { useFinanceApp, navItems } from './hooks/useFinanceApp';
import { HomeScreen } from './features/dashboard/HomeScreen';
import { TransactionsScreen } from './features/transactions/TransactionsScreen';
import { AddTransactionScreen } from './features/transactions/AddTransactionScreen';
import { TransactionDetailScreen } from './features/transactions/TransactionDetailScreen';
import { BudgetScreen } from './features/budgets/BudgetScreen';
import { AddBudgetScreen } from './features/budgets/AddBudgetScreen';
import { CategoriesScreen } from './features/categories/CategoriesScreen';
import { MoreScreen } from './features/settings/MoreScreen';
import { PreferencesScreen } from './features/settings/PreferencesScreen';
import { CurrencyScreen } from './features/settings/CurrencyScreen';
import { LanguageScreen } from './features/settings/LanguageScreen';
import { AppearanceScreen } from './features/settings/AppearanceScreen';
import { DateFormatScreen } from './features/settings/DateFormatScreen';
import { NotificationsScreen } from './features/settings/NotificationsScreen';
import { HelpScreen } from './features/settings/HelpScreen';
import { AboutScreen } from './features/settings/AboutScreen';
import { CloudSyncScreen } from './features/settings/CloudSyncScreen';
import { PaymentMethodsScreen } from './features/settings/PaymentMethodsScreen';
import { BudgetTypesScreen } from './features/settings/BudgetTypesScreen';
import { OnboardingScreen } from './features/settings/OnboardingScreen';
import { PinUnlockScreen, PrivacySecurityScreen } from './features/settings/PrivacySecurityScreen';
import { useCloudSync } from './services/CloudSyncContext';
import CloudSyncProvider from './services/CloudSyncProvider';
import { securityRepository } from './services/securityRepository';
import {
  assertBackupAccountBinding,
  assertClearAccountBinding,
  clearCloudFinanceData
} from './services/accountData';
import { supabaseClient, supabaseConfiguration } from './services/supabaseClient';
import { useI18n } from './i18n';

const AnalyticsScreen = lazy(() => import('./features/dashboard/AnalyticsScreen').then((m) => ({ default: m.AnalyticsScreen })));
const NotesScreen = lazy(() => import('./features/notes/NotesScreen').then((m) => ({ default: m.NotesScreen })));
const ExportDataScreen = lazy(() => import('./features/settings/ExportDataScreen').then((m) => ({ default: m.ExportDataScreen })));
const RestoreDataScreen = lazy(() => import('./features/settings/RestoreDataScreen').then((m) => ({ default: m.RestoreDataScreen })));
const CloudAccountPanel = lazy(() => import('./components/CloudAccountPanel'));

function App() {
  const app = useFinanceApp();
  const [cloudRuntimeActive, setCloudRuntimeActive] = useState(() => {
    if (typeof window !== 'undefined' && window.localStorage) {
      const hasAuth = Object.keys(window.localStorage).some(
        (key) => key.startsWith('sb-') || key.includes('supabase.auth.token')
      );
      if (hasAuth) return true;
    }
    return Boolean(supabaseConfiguration?.configured);
  });
  const content = (
    <MotionConfig reducedMotion="user">
      <AppContent app={app} activateCloudRuntime={() => setCloudRuntimeActive(true)} />
    </MotionConfig>
  );
  const shouldLoadCloudRuntime = cloudRuntimeActive ||
    (!app.isLoading && app.preferences && !app.preferences.onboardingCompleted);

  if (!shouldLoadCloudRuntime) return content;

  return <CloudSyncProvider repository={app.repository}>{content}</CloudSyncProvider>;
}

function AppContent({ app, activateCloudRuntime }) {
  const { auth, sync } = useCloudSync();
  const { t } = useI18n();
  const [isClearingData, setIsClearingData] = useState(false);
  const [securitySettings, setSecuritySettings] = useState(() => securityRepository.read());
  const [appUnlocked, setAppUnlocked] = useState(() => !securityRepository.read().appLockEnabled);
  const [notesUnlocked, setNotesUnlocked] = useState(false);
  const {
    tab,
    setTab,
    isLoading,
    preferences,
    status,
    setStatus,
    loadData,
    repository
  } = app;

  const lastNavClickRef = useRef({ tab: null, time: 0 });

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden' && securitySettings.appLockEnabled) {
        setAppUnlocked(false);
      }
      if (document.visibilityState === 'hidden' && securitySettings.notesLockEnabled) {
        setNotesUnlocked(false);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [securitySettings.appLockEnabled, securitySettings.notesLockEnabled]);

  const handleSecuritySettingsSave = (changes) => {
    const next = securityRepository.saveSettings(changes);
    setSecuritySettings(next);
  };

  const unlockWithPin = async (pin) => {
    if (!await securityRepository.verifyPin(pin)) throw new Error('That PIN is incorrect.');
    if (securitySettings.appLockEnabled) setAppUnlocked(true);
    if (tab === 'notes' && securitySettings.notesLockEnabled) setNotesUnlocked(true);
  };

  const unlockWithBiometric = async () => {
    if (!await securityRepository.authenticateBiometric()) {
      throw new Error('Biometric unlock is unavailable. Use your PIN instead.');
    }
    if (securitySettings.appLockEnabled) setAppUnlocked(true);
    if (tab === 'notes' && securitySettings.notesLockEnabled) setNotesUnlocked(true);
  };

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    const shell = document.querySelector('.app-shell');
    if (shell) shell.scrollTop = 0;
  }, [tab]);

  useEffect(() => {
    const themePref = preferences?.theme || (preferences?.lightMode === false ? 'dark' : (preferences?.lightMode === true ? 'light' : 'system'));
    const themeColorMeta = document.querySelector('meta[name="theme-color"]');

    const applyTheme = (isDark) => {
      if (isDark) {
        document.documentElement.classList.add('dark');
        document.body.classList.add('dark-theme');
        document.documentElement.setAttribute('data-theme', 'dark');
        if (themeColorMeta) themeColorMeta.setAttribute('content', '#111614');
      } else {
        document.documentElement.classList.remove('dark');
        document.body.classList.remove('dark-theme');
        document.documentElement.setAttribute('data-theme', 'light');
        if (themeColorMeta) themeColorMeta.setAttribute('content', '#17634f');
      }
    };

    if (themePref === 'system' && typeof window !== 'undefined' && window.matchMedia) {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      applyTheme(mediaQuery.matches);
      const listener = (event) => applyTheme(event.matches);
      if (mediaQuery.addEventListener) {
        mediaQuery.addEventListener('change', listener);
        return () => mediaQuery.removeEventListener('change', listener);
      } else if (mediaQuery.addListener) {
        mediaQuery.addListener(listener);
        return () => mediaQuery.removeListener(listener);
      }
    } else {
      applyTheme(themePref === 'dark');
    }
  }, [preferences?.theme, preferences?.lightMode]);

  const handleNavClick = (name) => {
    const now = Date.now();
    const isSameTab = tab === name;
    const isDoubleClick = isSameTab && (now - lastNavClickRef.current.time < 380);
    lastNavClickRef.current = { tab: name, time: now };

    if (!isSameTab) {
      setTab(name);
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      const shell = document.querySelector('.app-shell');
      if (shell) shell.scrollTop = 0;
      return;
    }

    if (isDoubleClick) {
      if (name === 'home') {
        void loadData();
      }
      window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
      const shell = document.querySelector('.app-shell');
      if (shell) shell.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      const scrollY = window.scrollY || document.documentElement.scrollTop || 0;
      const shellScroll = document.querySelector('.app-shell')?.scrollTop || 0;
      if (scrollY > 10 || shellScroll > 10) {
        window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
        const shell = document.querySelector('.app-shell');
        if (shell) shell.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  };

  const handleCloudSyncToggle = async (enabled) => {
    if (!auth || !sync) throw new Error('Cloud Sync is not ready yet.');
    const accountUserId = auth.user?.id;
    if (!accountUserId || !auth.user.email) {
      throw new Error('Connect a cloud account before enabling Cloud Sync.');
    }

    const currentStatus = await sync.refresh();
    if (!currentStatus) throw new Error('Unable to verify this device’s sync account.');
    if (enabled && currentStatus.ownerUserId && currentStatus.ownerUserId !== accountUserId) {
      throw new Error('This device is bound to another account. Sync is paused to protect its records.');
    }

    await sync.setSyncEnabled(enabled);
    if (enabled && currentStatus.ownerUserId !== accountUserId) {
      const preview = await sync.reviewInitialSync();
      if (!preview) {
        await sync.setSyncEnabled(false);
        throw new Error(sync.error || 'Could not create the initial sync preview.');
      }
      setTab('cloud-account');
    }
  };

  const handleExportJson = async () => {
    const accountUserId = auth?.user?.id || null;
    try {
      if (auth?.loading) throw new Error('Wait for the cloud account session to finish loading before exporting.');
      await assertBackupAccountBinding(repository, accountUserId);
      if (accountUserId !== (auth?.user?.id || null)) {
        throw new Error('The signed-in account changed. The backup was not exported.');
      }
      await app.handleExport({ includeNotes: !accountUserId });
    } catch (error) {
      setStatus({ type: 'error', message: error?.message || 'Could not verify backup account ownership.' });
    }
  };

  const handleClearData = async (expectedUserId) => {
    if (isClearingData) return;
    setIsClearingData(true);
    setStatus({ type: 'idle', message: '' });
    let cloudCleared = false;
    let syncPaused = false;
    try {
      if (sync?.busy) throw new Error('Wait for the current sync operation to finish before clearing data.');
      const currentUserId = auth?.user?.id || null;
      if (expectedUserId && currentUserId !== expectedUserId) {
        throw new Error('The signed-in account changed. No finance data was cleared.');
      }
      if (!expectedUserId && currentUserId) {
        throw new Error('A cloud account is now signed in. Reopen this action to confirm clearing that account too.');
      }
      await assertClearAccountBinding(repository, expectedUserId || null);

      if (expectedUserId) {
        if (auth?.loading) throw new Error('Wait for the cloud account session to finish loading.');
        if (!sync) throw new Error('Cloud sync is not ready. No finance data was cleared.');
        await sync.setSyncEnabled(false);
        syncPaused = true;
        await repository.pauseSyncForAccountClear(expectedUserId);
        await clearCloudFinanceData(supabaseClient, expectedUserId);
        cloudCleared = true;
      }

      await repository.clearLocalFinanceData(expectedUserId || null);
      const refreshed = await loadData();
      if (!refreshed) {
        throw new Error('The finance data reset completed, but the app could not reload its local state.');
      }
      if (expectedUserId && !await sync.refresh()) {
        setStatus({
          type: 'error',
          message: 'Local and cloud finance data were cleared, but the sync status could not be refreshed. Sync remains paused.'
        });
        return;
      }
      setStatus({
        type: 'success',
        message: expectedUserId
          ? 'Local finance data and Notes cleared, along with this account’s cloud finance rows. Your Auth account and security settings remain; sync is paused until a new sync preview.'
          : 'Local finance data and Notes cleared. Cloud account data and security settings were not changed.'
      });
    } catch (error) {
      const message = cloudCleared
        ? 'Cloud finance data was cleared, but the local device reset did not fully complete. {reason}'
        : expectedUserId
          ? syncPaused
            ? 'Cloud clear was not confirmed. Local finance rows were not cleared and sync remains paused. {reason}'
            : 'No local or cloud data was cleared. {reason}'
          : 'Local device data clear did not fully complete. {reason}';
      setStatus({
        type: 'error',
        message,
        messageParams: { reason: error?.message || t('Please try again.') }
      });
    } finally {
      setIsClearingData(false);
    }
  };

  if (isLoading) {
    return (
      <main className="loading-shell" aria-live="polite" aria-busy="true">
        <h2 className="loading-title">{t('Home')}</h2>
        <section className="loading-content">
          <div className="loading-card loading-card-wide">
            <div className="skeleton-line skeleton-line-lg" />
            <div className="skeleton-grid">
              <div className="skeleton-line" />
              <div className="skeleton-line" />
            </div>
          </div>

          <div className="loading-card loading-card-chart">
            <div className="skeleton-line skeleton-line-lg" />
            <div className="skeleton-bars">
              <span />
              <span />
              <span />
              <span />
              <span />
            </div>
          </div>

          <div className="loading-card loading-card-list">
            <div className="skeleton-line skeleton-line-lg" />
            <div className="skeleton-row"><span /><span /></div>
            <div className="skeleton-row"><span /><span /></div>
            <div className="skeleton-row">
              <span /><span />
            </div>
          </div>
        </section>
      </main>
    );
  }

  if (securitySettings.appLockEnabled && !appUnlocked) {
    return (
      <PinUnlockScreen
        title="App locked"
        description="Unlock PFA with your PIN or device biometrics."
        biometricEnabled={securitySettings.biometricEnabled}
        onUnlock={unlockWithPin}
        onBiometric={unlockWithBiometric}
      />
    );
  }

  if (preferences && !preferences.onboardingCompleted) {
    return (
      <OnboardingScreen
        onboardingName={app.onboardingName}
        setOnboardingName={app.setOnboardingName}
        status={status}
        auth={auth}
        sync={sync}
        onContinue={app.handleContinueOnboarding}
      />
    );
  }

  if (tab === 'notes') {
    if (securitySettings.notesLockEnabled && !notesUnlocked) {
      return (
        <PinUnlockScreen
          title="Notes locked"
          description="Unlock your personal notes with your PIN or device biometrics."
          biometricEnabled={securitySettings.biometricEnabled}
          onUnlock={unlockWithPin}
          onBiometric={unlockWithBiometric}
        />
      );
    }
    return (
      <Suspense fallback={<main className="account-shell" role="status">{t('Loading notes…')}</main>}>
        <NotesScreen onBack={() => { setNotesUnlocked(false); setTab('analytics'); }} />
      </Suspense>
    );
  }

  if (tab === 'privacy-security') {
    return (
      <PrivacySecurityScreen
        settings={securitySettings}
        onSaveSettings={handleSecuritySettingsSave}
        onBack={() => setTab('more')}
      />
    );
  }

  if (tab === 'add-transaction') {
    return (
      <AddTransactionScreen
        editingTransactionId={app.editingTransactionId}
        form={app.form}
        categories={app.categories}
        paymentMethods={app.paymentMethods}
        status={status}
        dateFormat={preferences?.dateFormat}
        onBack={() => setTab(app.editingTransactionId ? 'transactions' : 'home')}
        onChange={app.handleInputChange}
        onSubmit={app.handleSubmit}
      />
    );
  }

  if (tab === 'add-budget') {
    return (
      <AddBudgetScreen
        budgetFormRef={app.budgetFormRef}
        editingBudgetHistoryId={app.editingBudgetHistoryId}
        form={app.budgetForm}
        budgetTypes={app.budgetTypes}
        status={status}
        dateFormat={preferences?.dateFormat}
        onBack={() => setTab('budget')}
        onChange={app.handleBudgetFormChange}
        onSave={app.handleSaveBudget}
      />
    );
  }

  if (tab === 'transaction-detail') {
    return (
      <TransactionDetailScreen
        selectedTransaction={app.selectedTransaction}
        categoryMap={app.categoryMap}
        paymentMap={app.paymentMap}
        preferences={preferences}
        showDeleteConfirm={app.showDeleteConfirm}
        onBack={() => setTab(
          app.selectedTransaction?.historyType === 'budget'
            ? (app.selectedTransaction.returnTab || 'transactions')
            : 'transactions'
        )}
        onEditBudget={app.openBudgetHistoryEditor}
        onEditTransaction={app.openTransactionEditor}
        onRequestDelete={() => app.setShowDeleteConfirm(true)}
        onCancelDelete={() => app.setShowDeleteConfirm(false)}
        onConfirmDelete={app.handleDelete}
      />
    );
  }

  if (tab === 'account') {
    return (
      <CategoriesScreen
        categories={app.categories}
        selectedCategoryId={app.selectedCategoryId}
        categoryNameDraft={app.categoryNameDraft}
        setCategoryNameDraft={app.setCategoryNameDraft}
        categoryEditStatus={app.categoryEditStatus}
        setCategoryEditStatus={app.setCategoryEditStatus}
        showAddCategoryForm={app.showAddCategoryForm}
        setShowAddCategoryForm={app.setShowAddCategoryForm}
        categoryInput={app.categoryInput}
        setCategoryInput={app.setCategoryInput}
        categoryToDelete={app.categoryToDelete}
        setCategoryToDelete={app.setCategoryToDelete}
        onSelect={app.handleSelectCategory}
        onSave={app.handleSaveCategory}
        onAdd={app.handleAddCategory}
        onDelete={app.handleDeleteCategory}
        onBack={() => setTab('more')}
        defaultCategoryId={preferences?.defaultCategoryId}
        onSelectDefault={app.handleSaveDefaultCategory}
        onReorder={app.handleReorderCategories}
      />
    );
  }

  if (tab === 'cloud-account') {
    return (
      <Suspense fallback={<main className="account-shell" role="status">{t('Loading account tools…')}</main>}>
        <CloudAccountPanel
          auth={auth}
          sync={sync}
          onDataChanged={loadData}
          onBack={() => setTab('more')}
          onManageSync={() => setTab('cloud-sync')}
        />
      </Suspense>
    );
  }

  if (tab === 'cloud-sync') {
    return (
      <CloudSyncScreen
        auth={auth}
        sync={sync}
        onBack={() => setTab('more')}
        onOpenCloudAccount={() => setTab('cloud-account')}
        onToggleSync={handleCloudSyncToggle}
      />
    );
  }

  if (tab === 'payment-methods') {
    return (
      <PaymentMethodsScreen
        paymentMethods={app.paymentMethods}
        selectedPaymentMethodId={app.selectedPaymentMethodId}
        paymentMethodNameDraft={app.paymentMethodNameDraft}
        setPaymentMethodNameDraft={app.setPaymentMethodNameDraft}
        paymentMethodEditStatus={app.paymentMethodEditStatus}
        setPaymentMethodEditStatus={app.setPaymentMethodEditStatus}
        showAddPaymentMethodForm={app.showAddPaymentMethodForm}
        setShowAddPaymentMethodForm={app.setShowAddPaymentMethodForm}
        methodInput={app.methodInput}
        setMethodInput={app.setMethodInput}
        paymentMethodToDelete={app.paymentMethodToDelete}
        setPaymentMethodToDelete={app.setPaymentMethodToDelete}
        onSelect={app.handleSelectPaymentMethod}
        onSave={app.handleSavePaymentMethod}
        onAdd={app.handleAddMethod}
        onDelete={app.handleDeletePaymentMethod}
        onBack={() => setTab('more')}
        defaultPaymentMethodId={preferences?.defaultPaymentMethodId}
        onSelectDefault={app.handleSaveDefaultPaymentMethod}
        onReorder={app.handleReorderPaymentMethods}
      />
    );
  }

  if (tab === 'budget-types') {
    return (
      <BudgetTypesScreen
        budgetTypes={app.budgetTypes}
        selectedBudgetTypeId={app.selectedBudgetTypeId}
        budgetTypeNameDraft={app.budgetTypeNameDraft}
        setBudgetTypeNameDraft={app.setBudgetTypeNameDraft}
        budgetTypeEditStatus={app.budgetTypeEditStatus}
        setBudgetTypeEditStatus={app.setBudgetTypeEditStatus}
        budgetTypeInput={app.budgetTypeInput}
        setBudgetTypeInput={app.setBudgetTypeInput}
        budgetTypeToDelete={app.budgetTypeToDelete}
        setBudgetTypeToDelete={app.setBudgetTypeToDelete}
        onSelect={app.handleSelectBudgetType}
        onSave={app.handleSaveBudgetType}
        onAdd={app.handleAddBudgetType}
        onDelete={app.handleDeleteBudgetType}
        onBack={() => setTab('more')}
        defaultBudgetTypeId={preferences?.defaultBudgetTypeId}
        onSelectDefault={app.handleSaveDefaultBudgetType}
        onReorder={app.handleReorderBudgetTypes}
      />
    );
  }

  if (tab === 'preferences' || tab === 'date-format') {
    return (
      <DateFormatScreen
        currentDateFormat={preferences?.dateFormat || 'DD MMM YYYY'}
        onSaveDateFormat={app.handleSaveDateFormat}
        onBack={() => setTab('more')}
      />
    );
  }

  if (tab === 'notifications') {
    return (
      <NotificationsScreen
        notificationsEnabled={Boolean(preferences?.notificationsEnabled)}
        onSaveNotifications={app.handleSaveNotifications}
        onBack={() => setTab('more')}
      />
    );
  }

  if (tab === 'currency') {
    return (
      <CurrencyScreen
        currentCurrency={preferences?.currency || 'PKR'}
        onSelectCurrency={app.handleSaveCurrency}
        onBack={() => setTab('more')}
      />
    );
  }

  if (tab === 'language') {
    return (
      <LanguageScreen
        currentLanguage={preferences?.language || 'en'}
        onSelectLanguage={app.handleSaveLanguage}
        onBack={() => setTab('more')}
      />
    );
  }

  if (tab === 'appearance') {
    return (
      <AppearanceScreen
        currentTheme={preferences?.theme || (preferences?.lightMode === false ? 'dark' : (preferences?.lightMode === true ? 'light' : 'system'))}
        isLightMode={preferences?.lightMode !== false}
        onSaveAppearance={app.handleSaveAppearance}
        onBack={() => setTab('more')}
      />
    );
  }

  if (tab === 'help') {
    return <HelpScreen onBack={() => setTab('more')} />;
  }

  if (tab === 'about') {
    return <AboutScreen preferences={preferences} onBack={() => setTab('more')} />;
  }

  if (tab === 'export-data') {
    return (
      <Suspense fallback={<main className="account-shell" role="status">{t('Loading export tools…')}</main>}>
        <ExportDataScreen
          status={status}
          accountEmail={auth?.user?.email}
          accountUserId={auth?.user?.id || null}
          isClearingData={isClearingData}
          syncBusy={Boolean(sync?.busy)}
          onExportPdf={app.handleExportPdf}
          onExportJson={handleExportJson}
          onClearData={handleClearData}
          onBack={() => setTab('more')}
        />
      </Suspense>
    );
  }

  if (tab === 'restore-data') {
    return (
      <Suspense fallback={<main className="account-shell" role="status">{t('Loading restore tools…')}</main>}>
        <RestoreDataScreen
          fileInputRef={app.fileInputRef}
          status={status}
          setStatus={setStatus}
          restoreCandidate={app.restoreCandidate}
          setRestoreCandidate={app.setRestoreCandidate}
          migrationReport={app.migrationReport}
          showRestoreConfirm={app.showRestoreConfirm}
          setShowRestoreConfirm={app.setShowRestoreConfirm}
          isPreparingRestore={app.isPreparingRestore}
          onFileChange={app.handleRestoreFileChange}
          onConfirmRestore={app.handleConfirmRestore}
          onBack={() => setTab('more')}
        />
      </Suspense>
    );
  }

  return (
    <div className="app-shell">
      <header className={`topbar ${tab === 'home' ? 'topbar-home' : ''}`}>
        <h1>{t(tab === 'transactions' ? 'Transactions' : tab === 'analytics' ? 'Analytics' : tab === 'budget' ? 'Budget' : tab === 'more' ? 'More' : 'Home')}</h1>
        {tab === 'home' ? (
          <div className="topbar-actions">
            <button
              type="button"
              className="more-button"
              onClick={() => setTab('more')}
              aria-label={t('More options')}
              title={t('More')}
            >
              <Ellipsis size={22} />
            </button>
          </div>
        ) : null}
        {tab === 'budget' ? (
          <div className="topbar-actions">
            <button
              type="button"
              className="more-button"
              onClick={() => {
                app.setFocusBudgetAnalysis(true);
                setTab('analytics');
              }}
              aria-label={t('View budget analysis')}
              title={t('Budget analysis')}
            >
              <ChartNoAxesCombined size={22} strokeWidth={1.9} />
            </button>
          </div>
        ) : null}
        {tab === 'analytics' ? (
          <div className="topbar-actions">
            <button
              type="button"
              className="more-button notes-topbar-button"
              onClick={() => { setNotesUnlocked(false); setTab('notes'); }}
              aria-label={t('Open notes')}
              title={t('Notes')}
            >
              <Lightbulb size={21} strokeWidth={1.9} />
            </button>
          </div>
        ) : null}
      </header>

      <main className="content">
        <AnimatePresence mode="wait">
          <motion.div
            key={tab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.14, ease: 'easeOut' }}
          >
            {tab === 'home' && (
              <HomeScreen
                preferences={preferences}
                budgets={app.budgets}
                budgetHistory={app.budgetHistory}
                totalBudgetPaisa={app.totalBudgetPaisa}
                transactions={app.transactions}
                weeklySpending={app.weeklySpending}
                transactionHistory={app.transactionHistory}
                categoryMap={app.categoryMap}
                paymentMap={app.paymentMap}
                onOpenAddExpense={app.openAddExpense}
                onOpenBudget={() => setTab('budget')}
                onOpenTransactions={() => setTab('transactions')}
                onOpenTransaction={app.openTransactionDetail}
              />
            )}
            {tab === 'transactions' && (
              <TransactionsScreen
                transactionHistory={app.transactionHistory}
                categoryMap={app.categoryMap}
                paymentMap={app.paymentMap}
                dateFormat={preferences?.dateFormat}
                onOpenAddExpense={app.openAddExpense}
                onOpenBudget={app.openAddBudget}
                onOpenTransaction={app.openTransactionDetail}
              />
            )}
            {tab === 'analytics' && (
              <Suspense fallback={<div className="loading-card" role="status">{t('Loading analytics…')}</div>}>
                <AnalyticsScreen
                  transactions={app.transactions}
                  budgetHistory={app.budgetHistory}
                  budgets={app.budgets}
                  totalBudgetPaisa={app.totalBudgetPaisa}
                  monthlyBudget={app.displayedBudget}
                  monthlyExpense={app.monthlyExpense}
                  monthlyExpenseTrend={app.monthlyExpenseTrend}
                  monthlyBudgetTrend={app.monthlyBudgetTrend}
                  categoryTotals={app.categoryTotals}
                  paymentMethodTotals={app.paymentMethodTotals}
                  categoryMap={app.categoryMap}
                  paymentMap={app.paymentMap}
                  dateFormat={preferences?.dateFormat}
                  currency={preferences?.currency || 'PKR'}
                  onOpenTransaction={app.openTransactionDetail}
                  budgetAnalysisRef={app.budgetAnalysisRef}
                />
              </Suspense>
            )}
            {tab === 'budget' && (
              <BudgetScreen
                budgetHistory={app.budgetHistory}
                categoryMap={app.categoryMap}
                paymentMap={app.paymentMap}
                dateFormat={preferences?.dateFormat}
                onOpenAddBudget={app.openAddBudget}
                onOpenTransaction={app.openTransactionDetail}
              />
            )}
            {tab === 'more' && (
              <MoreScreen
                preferences={preferences}
                status={status}
                onOpenCloudAccount={() => {
                  activateCloudRuntime();
                  setTab('cloud-account');
                }}
                onOpenAccount={() => app.openAccount()}
                onOpenPaymentMethods={() => app.openPaymentMethods()}
                onOpenBudgetTypes={() => app.openBudgetTypes()}
                onOpenExport={() => {
                  setStatus({ type: 'idle', message: '' });
                  setTab('export-data');
                }}
                onOpenRestore={() => {
                  app.setRestoreCandidate(null);
                  setStatus({ type: 'idle', message: '' });
                  setTab('restore-data');
                }}
                onOpenCloudSync={() => {
                  activateCloudRuntime();
                  setTab('cloud-sync');
                }}
                onOpenCurrency={() => setTab('currency')}
                onOpenLanguage={() => setTab('language')}
                onOpenAppearance={() => setTab('appearance')}
                onOpenDateFormat={() => setTab('date-format')}
                onOpenNotifications={() => setTab('notifications')}
                onOpenPrivacySecurity={() => setTab('privacy-security')}
                onOpenPreferences={() => setTab('date-format')}
                onOpenHelp={() => setTab('help')}
                onOpenAbout={() => {
                  setTab('about');
                }}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      <nav className="bottom-nav" aria-label={t('Main navigation')}>
        {navItems.map((name) => {
          const isActive = tab === name;
          return (
            <button
              key={name}
              type="button"
              className={isActive ? 'nav-item active' : 'nav-item'}
              onClick={() => handleNavClick(name)}
              aria-current={isActive ? 'page' : undefined}
            >
              <span className="nav-icon" aria-hidden="true">
                {name === 'home' && <House size={20} strokeWidth={1.9} />}
                {name === 'transactions' && <ArrowLeftRight size={20} strokeWidth={1.9} />}
                {name === 'analytics' && <ChartNoAxesCombined size={20} strokeWidth={1.9} />}
                {name === 'budget' && <WalletCards size={20} strokeWidth={1.9} />}
              </span>
              <span>{t(name === 'home' ? 'Home' : name === 'transactions' ? 'Transactions' : name === 'analytics' ? 'Analytics' : 'Budget')}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

export default App;
