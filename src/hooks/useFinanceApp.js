import { useEffect, useMemo, useRef, useState } from 'react';
import { financeRepository } from '../services/financeRepository';
import { defaultCategories, defaultPaymentMethods } from '../data/defaultData';
import { defaultLanguageCode, supportedLanguages } from '../data/languages';
import { setLanguage } from '../i18n';
import {
  buildMonthlyBudgetTrend,
  buildMonthlyExpenseTrend,
  buildWeeklyBalanceTrend,
  calculateCumulativeBudgetTotal,
  calculateCategoryExpenseTotals,
  calculateExpenseTotal,
  calculateFinanceDashboard,
  dateFormatOptions,
  formatDate,
  fromPaisa,
  getLocalDateString,
  parseBackupPayload,
  setGlobalCurrency,
  toPaisa,
  validateTransaction
} from '../lib/finance';
import {
  checkAndNotifyBudgetThreshold,
  requestNotificationPermission
} from '../services/notifications';
import { notesRepository } from '../services/notesRepository';

export const navItems = ['home', 'transactions', 'analytics', 'budget'];
export const budgetCategories = ['Salary', 'Freelance', 'Other'];
const onboardingNameDraftKey = 'pws-onboarding-name-draft';
export const defaultBudgetTypes = [
  { id: 'bt-salary', name: 'Salary' },
  { id: 'bt-freelance', name: 'Freelance' },
  { id: 'bt-business', name: 'Business' },
  { id: 'bt-investment', name: 'Investment' },
  { id: 'bt-other', name: 'Other' }
];

const initialForm = {
  title: '',
  amount: '',
  categoryId: defaultCategories.find((category) => category.name === 'Other')?.id || defaultCategories[0].id,
  paymentMethodId: defaultPaymentMethods.find((method) => method.name === 'Cash')?.id || defaultPaymentMethods[0].id,
  date: getLocalDateString(),
  notes: ''
};

export function useFinanceApp(repository = financeRepository) {
  const [tab, setTab] = useState('home');
  const [transactions, setTransactions] = useState([]);
  const [budgetHistory, setBudgetHistory] = useState([]);
  const [categories, setCategories] = useState(defaultCategories);
  const [paymentMethods, setPaymentMethods] = useState(defaultPaymentMethods);
  const [budgets, setBudgets] = useState([]);
  const [budgetForm, setBudgetForm] = useState({
    date: getLocalDateString(),
    budgetCategory: 'Salary',
    amount: '',
    description: '',
    periodType: 'month',
    durationDays: ''
  });
  const [editingBudgetHistoryId, setEditingBudgetHistoryId] = useState(null);
  const [form, setForm] = useState(initialForm);
  const [status, setStatus] = useState({ type: 'idle', message: '' });
  const [categoryInput, setCategoryInput] = useState('');
  const [methodInput, setMethodInput] = useState('');
  const [preferences, setPreferences] = useState(null);
  const [preferenceDateFormatDraft, setPreferenceDateFormatDraft] = useState('DD MMM YYYY');
  const [preferenceNotificationsDraft, setPreferenceNotificationsDraft] = useState(false);
  const [preferenceSaveStatus, setPreferenceSaveStatus] = useState({ type: 'idle', message: '' });
  const [onboardingName, setOnboardingNameState] = useState(() => (
    typeof window === 'undefined' ? '' : (window.localStorage.getItem(onboardingNameDraftKey) || '')
  ));
  const [isLoading, setIsLoading] = useState(true);
  const [selectedTransaction, setSelectedTransaction] = useState(null);
  const [editingTransactionId, setEditingTransactionId] = useState(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [focusBudgetAnalysis, setFocusBudgetAnalysis] = useState(false);
  const [showAddCategoryForm, setShowAddCategoryForm] = useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState(null);
  const [categoryNameDraft, setCategoryNameDraft] = useState('');
  const [categoryEditStatus, setCategoryEditStatus] = useState({ type: 'idle', message: '' });
  const [categoryToDelete, setCategoryToDelete] = useState(null);
  const [selectedPaymentMethodId, setSelectedPaymentMethodId] = useState(null);
  const [paymentMethodNameDraft, setPaymentMethodNameDraft] = useState('');
  const [paymentMethodEditStatus, setPaymentMethodEditStatus] = useState({ type: 'idle', message: '' });
  const [paymentMethodToDelete, setPaymentMethodToDelete] = useState(null);
  const [showAddPaymentMethodForm, setShowAddPaymentMethodForm] = useState(false);
  const [budgetTypes, setBudgetTypes] = useState(defaultBudgetTypes);
  const [selectedBudgetTypeId, setSelectedBudgetTypeId] = useState(null);
  const [budgetTypeNameDraft, setBudgetTypeNameDraft] = useState('');
  const [budgetTypeEditStatus, setBudgetTypeEditStatus] = useState({ type: 'idle', message: '' });
  const [budgetTypeInput, setBudgetTypeInput] = useState('');
  const [budgetTypeToDelete, setBudgetTypeToDelete] = useState(null);
  const [restoreCandidate, setRestoreCandidate] = useState(null);
  const [migrationReport, setMigrationReport] = useState(null);
  const [showRestoreConfirm, setShowRestoreConfirm] = useState(false);
  const [isPreparingRestore, setIsPreparingRestore] = useState(false);

  const setOnboardingName = (name) => {
    setOnboardingNameState(name);
    window.localStorage.setItem(onboardingNameDraftKey, name);
  };
  const fileInputRef = useRef(null);
  const budgetFormRef = useRef(null);
  const budgetAnalysisRef = useRef(null);

  const categoryMap = useMemo(
    () => Object.fromEntries(categories.map((category) => [category.id, category])),
    [categories]
  );

  const paymentMap = useMemo(
    () => Object.fromEntries(paymentMethods.map((method) => [method.id, method])),
    [paymentMethods]
  );

  const monthlyExpense = useMemo(
    () => calculateExpenseTotal(transactions, getLocalDateString().slice(0, 7)),
    [transactions]
  );

  const dashboardFinance = useMemo(() => {
    return calculateFinanceDashboard({
      budgetHistory,
      budgets,
      transactions,
      currentDate: new Date()
    });
  }, [budgetHistory, budgets, transactions]);

  const totalBudgetPaisa = useMemo(() => {
    return calculateCumulativeBudgetTotal(budgets, budgetHistory);
  }, [budgets, budgetHistory]);

  const filteredTransactions = useMemo(
    () => [...transactions].filter((tx) => tx.type === 'expense').sort((a, b) => (b.date || '').localeCompare(a.date || '')),
    [transactions]
  );

  const transactionHistory = useMemo(() => [
    ...filteredTransactions.map((transaction) => ({ ...transaction, historyType: 'expense' })),
    ...budgetHistory.map((entry) => ({ ...entry, historyType: 'budget' }))
  ].sort((a, b) => (
    String(b.date || '').localeCompare(String(a.date || '')) ||
    String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
  )), [filteredTransactions, budgetHistory]);

  const weeklySpending = useMemo(() => {
    return buildWeeklyBalanceTrend({
      transactions,
      budgetHistory,
      budgets
    });
  }, [transactions, budgets, budgetHistory]);

  const categoryTotals = useMemo(() => {
    const totalsByCategory = calculateCategoryExpenseTotals(transactions, getLocalDateString().slice(0, 7));
    return Object.entries(totalsByCategory)
      .map(([categoryId, total]) => [categoryMap[categoryId]?.name || 'Unknown', total])
      .sort((a, b) => b[1] - a[1]);
  }, [transactions, categoryMap]);

  const paymentMethodTotals = useMemo(() => {
    const totals = transactions.reduce((result, transaction) => {
      if (!transaction.date?.startsWith(getLocalDateString().slice(0, 7))) return result;
      const methodId = transaction.paymentMethodId || 'unknown';
      result[methodId] = (result[methodId] || 0) + Number(transaction.amount || 0);
      return result;
    }, {});
    return Object.entries(totals)
      .map(([methodId, amount]) => ({
        label: paymentMap[methodId]?.name || 'Unknown',
        amount
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [transactions, paymentMap]);

  const monthlyExpenseTrend = useMemo(
    () => buildMonthlyExpenseTrend(transactions, 6),
    [transactions]
  );

  const monthlyBudgetTrend = useMemo(
    () => buildMonthlyBudgetTrend(transactions, budgets, budgetHistory, 6),
    [transactions, budgets, budgetHistory]
  );

  const loadData = async () => {
    try {
      const {
        transactions: allTx,
        categories: allCategories,
        paymentMethods: allMethods,
        budgets: allBudgets,
        budgetHistory: allBudgetHistory,
        preferences: appPreferences
      } = await repository.loadData();

      setTransactions(allTx.filter((tx) => tx.type === 'expense').map((tx) => ({ ...tx, amount: fromPaisa(Number(tx.amount || 0)) })));
      setBudgetHistory(allBudgetHistory);
      let loadedCategories = allCategories.filter((category) => category.type === 'expense');
      if (Array.isArray(appPreferences?.categoryOrder) && appPreferences.categoryOrder.length > 0) {
        const orderMap = new Map(appPreferences.categoryOrder.map((id, index) => [id, index]));
        loadedCategories.sort((a, b) => {
          const orderA = orderMap.has(a.id) ? orderMap.get(a.id) : 9999;
          const orderB = orderMap.has(b.id) ? orderMap.get(b.id) : 9999;
          return orderA - orderB;
        });
      }
      setCategories(loadedCategories);

      let loadedMethods = allMethods.length ? allMethods : defaultPaymentMethods;
      if (Array.isArray(appPreferences?.paymentMethodOrder) && appPreferences.paymentMethodOrder.length > 0) {
        const orderMap = new Map(appPreferences.paymentMethodOrder.map((id, index) => [id, index]));
        loadedMethods.sort((a, b) => {
          const orderA = orderMap.has(a.id) ? orderMap.get(a.id) : 9999;
          const orderB = orderMap.has(b.id) ? orderMap.get(b.id) : 9999;
          return orderA - orderB;
        });
      }
      setPaymentMethods(loadedMethods);

      if (Array.isArray(appPreferences?.budgetTypes) && appPreferences.budgetTypes.length > 0) {
        setBudgetTypes(appPreferences.budgetTypes);
      }
      setBudgets(allBudgets);
      const loadedPrefs = {
        id: 'app',
        currency: 'PKR',
        lightMode: true,
        dateFormat: 'DD MMM YYYY',
        language: defaultLanguageCode,
        notificationsEnabled: false,
        ...(appPreferences || {}),
        dateFormat: dateFormatOptions.includes(appPreferences?.dateFormat)
          ? appPreferences.dateFormat
          : 'DD MMM YYYY',
        language: supportedLanguages.some((language) => language.code === appPreferences?.language)
          ? appPreferences.language
          : defaultLanguageCode,
        notificationsEnabled: Boolean(appPreferences?.notificationsEnabled)
      };
      setPreferences(loadedPrefs);
      setLanguage(loadedPrefs.language);
      setGlobalCurrency(loadedPrefs.currency);
      return true;
    } catch (error) {
      setStatus({ type: 'error', message: 'Failed to load saved data.' });
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (tab !== 'analytics' || !focusBudgetAnalysis) return;
    budgetAnalysisRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setFocusBudgetAnalysis(false);
  }, [tab, focusBudgetAnalysis]);

  const handleContinueOnboarding = async () => {
    const nextPreferences = {
      ...(preferences || { id: 'app', currency: 'PKR', lightMode: true }),
      name: onboardingName.trim(),
      onboardingCompleted: true
    };

    setIsLoading(true);
    try {
      await Promise.all([
        repository.savePreferences(nextPreferences),
        new Promise((resolve) => window.setTimeout(resolve, 1150))
      ]);
      window.localStorage.removeItem(onboardingNameDraftKey);
      setPreferences(nextPreferences);
    } catch (error) {
      setStatus({ type: 'error', message: 'Could not save setup. Please try again.' });
    } finally {
      setIsLoading(false);
    }
  };

  const openPreferences = () => {
    setPreferenceDateFormatDraft(preferences?.dateFormat || 'DD MMM YYYY');
    setPreferenceNotificationsDraft(Boolean(preferences?.notificationsEnabled));
    setPreferenceSaveStatus({ type: 'idle', message: '' });
    setTab('preferences');
  };

  const handleSavePreferences = async (event) => {
    event.preventDefault();
    const nextPreferences = {
      ...(preferences || { id: 'app', currency: 'PKR', lightMode: true }),
      dateFormat: preferenceDateFormatDraft,
      notificationsEnabled: preferenceNotificationsDraft
    };
    try {
      await repository.savePreferences(nextPreferences);
      setLanguage(nextPreferences.language || defaultLanguageCode);
      setPreferences(nextPreferences);
      setPreferenceSaveStatus({ type: 'success', message: 'Preferences saved.' });
    } catch (error) {
      setPreferenceSaveStatus({ type: 'error', message: 'Could not save preferences. Please try again.' });
    }
  };

  const handleSaveCurrency = async (currencyCode) => {
    const nextPreferences = {
      ...(preferences || { id: 'app', lightMode: true, dateFormat: 'DD MMM YYYY' }),
      currency: currencyCode
    };
    try {
      await repository.savePreferences(nextPreferences);
      setPreferences(nextPreferences);
      setGlobalCurrency(currencyCode);
      return { success: true };
    } catch (error) {
      return { success: false, error: 'Could not save currency preference.' };
    }
  };

  const handleSaveLanguage = async (languageCode) => {
    if (!supportedLanguages.some((language) => language.code === languageCode)) {
      return { success: false, error: 'Unsupported language.' };
    }

    const nextPreferences = {
      ...(preferences || { id: 'app', currency: 'PKR', language: defaultLanguageCode }),
      language: languageCode
    };
    try {
      await repository.savePreferences(nextPreferences);
      setPreferences(nextPreferences);
      return { success: true };
    } catch (error) {
      return { success: false, error: 'Could not save language preference.' };
    }
  };

  const handleSaveAppearance = async (themeMode) => {
    const isSystem = themeMode === 'system';
    const isDark = themeMode === 'dark' || themeMode === false;
    const isLight = isSystem ? null : (themeMode === 'light' || themeMode === true);
    const resolvedTheme = isSystem ? 'system' : (isDark ? 'dark' : 'light');

    const nextPreferences = {
      ...(preferences || { id: 'app', currency: 'PKR', dateFormat: 'DD MMM YYYY' }),
      theme: resolvedTheme,
      lightMode: isLight
    };
    try {
      await repository.savePreferences(nextPreferences);
      setPreferences(nextPreferences);
      return { success: true };
    } catch (error) {
      return { success: false, error: 'Could not save appearance preference.' };
    }
  };

  const handleSaveDateFormat = async (dateFormat) => {
    const nextPreferences = {
      ...(preferences || { id: 'app', lightMode: true, currency: 'PKR' }),
      dateFormat
    };
    try {
      await repository.savePreferences(nextPreferences);
      setPreferences(nextPreferences);
      setPreferenceDateFormatDraft(dateFormat);
      return { success: true };
    } catch (error) {
      return { success: false, error: 'Could not save date format.' };
    }
  };

  const handleSaveNotifications = async (enabled) => {
    const nextEnabled = Boolean(enabled);
    if (nextEnabled) {
      await requestNotificationPermission();
    }
    const nextPreferences = {
      ...(preferences || { id: 'app', lightMode: true, currency: 'PKR' }),
      notificationsEnabled: nextEnabled
    };
    try {
      await repository.savePreferences(nextPreferences);
      setPreferences(nextPreferences);
      setPreferenceNotificationsDraft(nextEnabled);
      return { success: true };
    } catch (error) {
      return { success: false, error: 'Could not save notification settings.' };
    }
  };

  const handleInputChange = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setStatus({ type: 'idle', message: '' });
  };

  const handleBudgetFormChange = (event) => {
    const { name, value } = event.target;
    setBudgetForm((current) => ({ ...current, [name]: value }));
    setStatus({ type: 'idle', message: '' });
  };

  const handleSaveBudget = async (event) => {
    event.preventDefault();
    const { date, budgetCategory, amount, description, periodType = 'month', durationDays = '' } = budgetForm;
    const numericAmount = Number(amount);
    const parsedDate = new Date(`${date}T00:00:00`);
    const amountIsValid = (
      Number.isFinite(numericAmount) &&
      numericAmount > 0 &&
      /^\d+(\.\d{1,2})?$/.test(amount) &&
      Number.isSafeInteger(toPaisa(numericAmount))
    );
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      Number.isNaN(parsedDate.getTime()) ||
      parsedDate.getFullYear() !== Number(date.slice(0, 4)) ||
      parsedDate.getMonth() + 1 !== Number(date.slice(5, 7)) ||
      parsedDate.getDate() !== Number(date.slice(8, 10)) ||
      !amountIsValid
    ) {
      setStatus({ type: 'error', message: 'Enter a valid date and positive budget amount.' });
      return;
    }

    const isCustomDays = periodType === 'custom_days';
    const parsedDurationDays = isCustomDays ? Number(durationDays) : null;
    if (isCustomDays && (!Number.isInteger(parsedDurationDays) || parsedDurationDays <= 0 || parsedDurationDays > 365)) {
      setStatus({ type: 'error', message: 'Enter a valid number of days between 1 and 365.' });
      return;
    }

    const month = date.slice(0, 7);
    const paisaAmount = toPaisa(numericAmount);
    const timestamp = new Date();
    try {
      await repository.saveBudgetHistory({
        id: editingBudgetHistoryId,
        month,
        budgetCategory,
        date,
        amount: paisaAmount,
        description,
        periodType: isCustomDays ? 'custom_days' : 'month',
        durationDays: isCustomDays ? parsedDurationDays : null,
        timestamp
      });
      await loadData();
      setEditingBudgetHistoryId(null);
      const defaultBudgetType = (preferences?.budgetTypes || budgetTypes).find(
        (b) => b.id === preferences?.defaultBudgetTypeId
      )?.name || budgetTypes[0]?.name || 'Salary';
      setBudgetForm({
        date: getLocalDateString(),
        budgetCategory: defaultBudgetType,
        amount: '',
        description: '',
        periodType: 'month',
        durationDays: ''
      });
      setSelectedTransaction(null);
      setStatus({ type: 'success', message: 'Budget saved.' });
      setTab('budget');
    } catch (error) {
      setStatus({ type: 'error', message: 'Could not save budget. Please try again.' });
    }
  };

  const openAddBudget = () => {
    setEditingBudgetHistoryId(null);
    const defaultBudgetType = (preferences?.budgetTypes || budgetTypes).find(
      (b) => b.id === preferences?.defaultBudgetTypeId
    )?.name || budgetTypes[0]?.name || 'Salary';
    setBudgetForm({
      date: getLocalDateString(),
      budgetCategory: defaultBudgetType,
      amount: '',
      description: '',
      periodType: 'month',
      durationDays: ''
    });
    setStatus({ type: 'idle', message: '' });
    setTab('add-budget');
  };

  const openBudgetHistoryEditor = (entry) => {
    setEditingBudgetHistoryId(entry.id);
    setBudgetForm({
      date: entry.date,
      budgetCategory: entry.budgetCategory || 'Other',
      amount: entry.amount === null ? '' : String(fromPaisa(entry.amount)),
      description: entry.description || '',
      periodType: entry.periodType || 'month',
      durationDays: entry.durationDays ? String(entry.durationDays) : ''
    });
    setStatus({ type: 'idle', message: '' });
    setTab('add-budget');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    const validation = validateTransaction(form);
    if (!validation.isValid) {
      setStatus({ type: 'error', message: validation.errors[0] });
      return;
    }

    const defaultCategoryId = categories.find((category) => category.name === 'Other')?.id || categories[0]?.id || defaultCategories[0].id;
    const defaultPaymentMethodId = paymentMethods.find((method) => method.name === 'Cash')?.id || paymentMethods[0]?.id || defaultPaymentMethods[0].id;
    const nextPayload = {
      title: form.title.trim(),
      amount: toPaisa(Number(form.amount)),
      type: 'expense',
      categoryId: form.categoryId || defaultCategoryId,
      paymentMethodId: form.paymentMethodId || defaultPaymentMethodId,
      date: form.date,
      notes: form.notes.trim(),
      createdAt: editingTransactionId
        ? (selectedTransaction?.createdAt || new Date().toISOString())
        : new Date().toISOString()
    };

    try {
      await repository.saveTransaction(editingTransactionId, nextPayload);
      const currentMonth = getLocalDateString().slice(0, 7);
      const previousTransaction = editingTransactionId
        ? transactions.find((transaction) => transaction.id === editingTransactionId)
        : null;
      const previousMonthlyExpense = previousTransaction?.date?.startsWith(currentMonth)
        ? toPaisa(previousTransaction.amount)
        : 0;
      const nextMonthlyExpense = nextPayload.date.startsWith(currentMonth) ? nextPayload.amount : 0;
      const updatedMonthlyExpense = fromPaisa(
        toPaisa(monthlyExpense) - previousMonthlyExpense + nextMonthlyExpense
      );
      checkAndNotifyBudgetThreshold({
        enabled: Boolean(preferences?.notificationsEnabled),
        monthlyExpense: updatedMonthlyExpense,
        monthlyBudget: dashboardFinance.displayedBudget,
        month: currentMonth,
        currency: preferences?.currency || 'PKR'
      });
      setForm({
        ...initialForm,
        categoryId: categories.find((category) => category.name === 'Other')?.id || categories[0]?.id || defaultCategories[0].id,
        paymentMethodId: paymentMethods.find((method) => method.name === 'Cash')?.id || paymentMethods[0]?.id || defaultPaymentMethods[0].id
      });
      setStatus({ type: 'idle', message: '' });
      setEditingTransactionId(null);
      setSelectedTransaction(null);
      await loadData();
      setTab('transactions');
    } catch (error) {
      setStatus({ type: 'error', message: 'Could not save transaction. Please try again.' });
    }
  };

  const handleDelete = async () => {
    if (!selectedTransaction?.id) return;
    await repository.deleteTransactionOrBudgetHistory(selectedTransaction);
    const destination = selectedTransaction.returnTab || 'transactions';
    setShowDeleteConfirm(false);
    setSelectedTransaction(null);
    setStatus({ type: 'idle', message: '' });
    await loadData();
    setTab(destination);
  };

  const handleAddCategory = async () => {
    const trimmed = categoryInput.trim();
    if (!trimmed) {
      setCategoryEditStatus({ type: 'error', message: 'Enter a category name.' });
      return;
    }
    if (categories.some((category) => category.name.toLocaleLowerCase() === trimmed.toLocaleLowerCase())) {
      setCategoryEditStatus({ type: 'error', message: 'A category with this name already exists.' });
      return;
    }

    const uniqueSuffix = globalThis.crypto?.randomUUID?.().slice(0, 8) || Math.random().toString(36).slice(2, 8);
    const category = { id: `cat-${Date.now()}-${uniqueSuffix}`, name: trimmed, type: 'expense' };
    try {
      await repository.createCategory(category);
      const nextCategories = [...categories, category];
      setCategories(nextCategories);
      setCategoryInput('');
      setShowAddCategoryForm(false);
      setCategoryEditStatus({ type: 'success', message: 'Category added.' });
      if (preferences?.categoryOrder) {
        const nextPreferences = {
          ...preferences,
          categoryOrder: nextCategories.map((c) => c.id)
        };
        await repository.savePreferences(nextPreferences);
        setPreferences(nextPreferences);
      }
    } catch (error) {
      setCategoryEditStatus({ type: 'error', message: 'Could not add the category. Please try again.' });
    }
  };

  const handleAddMethod = async () => {
    const trimmed = methodInput.trim();
    if (!trimmed) {
      setPaymentMethodEditStatus({ type: 'error', message: 'Enter a payment method name.' });
      return;
    }
    if (paymentMethods.some((method) => method.name.toLocaleLowerCase() === trimmed.toLocaleLowerCase())) {
      setPaymentMethodEditStatus({ type: 'error', message: 'A payment method with this name already exists.' });
      return;
    }

    const uniqueSuffix = globalThis.crypto?.randomUUID?.().slice(0, 8) || Math.random().toString(36).slice(2, 8);
    const method = {
      id: `pm-${Date.now()}-${uniqueSuffix}`,
      name: trimmed
    };
    try {
      await repository.createPaymentMethod(method);
      const nextMethods = [...paymentMethods, method];
      setPaymentMethods(nextMethods);
      setSelectedPaymentMethodId(method.id);
      setPaymentMethodNameDraft(method.name);
      setMethodInput('');
      setShowAddPaymentMethodForm(false);
      setPaymentMethodEditStatus({ type: 'success', message: 'Payment method added.' });
      if (preferences?.paymentMethodOrder) {
        const nextPreferences = {
          ...preferences,
          paymentMethodOrder: nextMethods.map((m) => m.id)
        };
        await repository.savePreferences(nextPreferences);
        setPreferences(nextPreferences);
      }
    } catch (error) {
      setPaymentMethodEditStatus({ type: 'error', message: 'Could not add the payment method. Please try again.' });
    }
  };

  const openAccount = (category = null) => {
    setSelectedCategoryId(category?.id || null);
    setCategoryNameDraft(category?.name || '');
    setShowAddCategoryForm(false);
    setCategoryEditStatus({ type: 'idle', message: '' });
    setTab('account');
  };

  const openPaymentMethods = (method = null) => {
    setSelectedPaymentMethodId(method?.id || null);
    setPaymentMethodNameDraft(method?.name || '');
    setShowAddPaymentMethodForm(false);
    setMethodInput('');
    setPaymentMethodEditStatus({ type: 'idle', message: '' });
    setTab('payment-methods');
  };

  const handleSelectPaymentMethod = (method) => {
    setSelectedPaymentMethodId(method.id);
    setPaymentMethodNameDraft(method.name);
    setPaymentMethodEditStatus({ type: 'idle', message: '' });
  };

  const handleSavePaymentMethod = async (event) => {
    if (event?.preventDefault) event.preventDefault();
    const methodName = paymentMethodNameDraft.trim();
    if (!selectedPaymentMethodId || !methodName) {
      setPaymentMethodEditStatus({ type: 'error', message: 'Enter a payment method name before saving.' });
      return;
    }
    if (paymentMethods.some((method) => (
      method.id !== selectedPaymentMethodId &&
      method.name.toLocaleLowerCase() === methodName.toLocaleLowerCase()
    ))) {
      setPaymentMethodEditStatus({ type: 'error', message: 'A payment method with this name already exists.' });
      return;
    }

    try {
      const updated = await repository.updatePaymentMethod(selectedPaymentMethodId, methodName);
      if (!updated) {
        setPaymentMethodEditStatus({ type: 'error', message: 'This payment method no longer exists. Reopen Payment Methods to refresh the list.' });
        return;
      }
      setPaymentMethods((current) => current
        .map((method) => method.id === selectedPaymentMethodId ? { ...method, name: methodName } : method));
      setSelectedPaymentMethodId(null);
      setPaymentMethodNameDraft('');
      setPaymentMethodEditStatus({ type: 'success', message: 'Payment method updated.' });
    } catch (error) {
      setPaymentMethodEditStatus({ type: 'error', message: 'Could not update the payment method. Please try again.' });
    }
  };

  const handleSaveDefaultPaymentMethod = async (paymentMethodId) => {
    const nextPreferences = {
      ...(preferences || { id: 'app', lightMode: true, currency: 'PKR' }),
      defaultPaymentMethodId: paymentMethodId
    };
    try {
      await repository.savePreferences(nextPreferences);
      setPreferences(nextPreferences);
      setPaymentMethodEditStatus({ type: 'success', message: 'Default payment method updated.' });
      return { success: true };
    } catch (error) {
      setPaymentMethodEditStatus({ type: 'error', message: 'Could not save default payment method.' });
      return { success: false };
    }
  };

  const handleDeletePaymentMethod = async () => {
    if (!paymentMethodToDelete) return;
    if (paymentMethods.length <= 1) {
      setPaymentMethodEditStatus({ type: 'error', message: 'At least one payment method must remain.' });
      setPaymentMethodToDelete(null);
      return;
    }

    try {
      let generalMethod = paymentMethods.find((m) => m.name.toLowerCase() === 'general');
      let updatedMethodsList = [...paymentMethods];

      if (!generalMethod) {
        if (paymentMethodToDelete.name.toLowerCase() !== 'general') {
          generalMethod = {
            id: 'pm-general',
            name: 'General'
          };
          await repository.createPaymentMethod(generalMethod);
          updatedMethodsList.push(generalMethod);
        } else {
          generalMethod = paymentMethods.find((m) => m.id !== paymentMethodToDelete.id);
        }
      }

      await repository.deletePaymentMethod(paymentMethodToDelete.id, generalMethod.id);

      setTransactions((current) => current.map((tx) => (
        tx.paymentMethodId === paymentMethodToDelete.id
          ? { ...tx, paymentMethodId: generalMethod.id, paymentMethodName: generalMethod.name }
          : tx
      )));

      const remainingMethods = updatedMethodsList.filter((method) => method.id !== paymentMethodToDelete.id);
      setPaymentMethods(remainingMethods);

      if (selectedPaymentMethodId === paymentMethodToDelete.id) {
        setSelectedPaymentMethodId(null);
        setPaymentMethodNameDraft('');
      }

      if (preferences?.defaultPaymentMethodId === paymentMethodToDelete.id) {
        const nextPreferences = {
          ...(preferences || { id: 'app', lightMode: true, currency: 'PKR' }),
          defaultPaymentMethodId: generalMethod.id,
          paymentMethodOrder: remainingMethods.map((m) => m.id)
        };
        await repository.savePreferences(nextPreferences);
        setPreferences(nextPreferences);
      } else if (preferences?.paymentMethodOrder) {
        const nextPreferences = {
          ...preferences,
          paymentMethodOrder: remainingMethods.map((m) => m.id)
        };
        await repository.savePreferences(nextPreferences);
        setPreferences(nextPreferences);
      }

      setPaymentMethodEditStatus({
        type: 'success',
        message: `Payment method deleted. Transactions using it were moved to ${generalMethod.name}.`
      });
      setPaymentMethodToDelete(null);
    } catch (error) {
      setPaymentMethodEditStatus({ type: 'error', message: 'Could not remove the payment method. Please try again.' });
      setPaymentMethodToDelete(null);
    }
  };

  const handleSelectCategory = (category) => {
    setSelectedCategoryId(category.id);
    setCategoryNameDraft(category.name);
    setCategoryEditStatus({ type: 'idle', message: '' });
  };

  const handleSaveCategory = async (event) => {
    if (event?.preventDefault) event.preventDefault();
    const categoryName = categoryNameDraft.trim();
    if (!selectedCategoryId || !categoryName) {
      setCategoryEditStatus({ type: 'error', message: 'Enter a category name before saving.' });
      return;
    }
    if (categories.some((category) => (
      category.id !== selectedCategoryId &&
      category.name.toLocaleLowerCase() === categoryName.toLocaleLowerCase()
    ))) {
      setCategoryEditStatus({ type: 'error', message: 'A category with this name already exists.' });
      return;
    }

    try {
      const updated = await repository.updateCategory(selectedCategoryId, categoryName);
      if (!updated) {
        setCategoryEditStatus({ type: 'error', message: 'This category no longer exists. Reopen Categories to refresh the list.' });
        return;
      }
      setCategories((current) => current.map((category) => (
        category.id === selectedCategoryId ? { ...category, name: categoryName } : category
      )));
      setSelectedCategoryId(null);
      setCategoryNameDraft('');
      setCategoryEditStatus({ type: 'success', message: 'Category updated.' });
    } catch (error) {
      setCategoryEditStatus({ type: 'error', message: 'Could not update the category. Please try again.' });
    }
  };

  const handleSaveDefaultCategory = async (categoryId) => {
    const nextPreferences = {
      ...(preferences || { id: 'app', lightMode: true, currency: 'PKR' }),
      defaultCategoryId: categoryId
    };
    try {
      await repository.savePreferences(nextPreferences);
      setPreferences(nextPreferences);
      setCategoryEditStatus({ type: 'success', message: 'Default category updated.' });
      return { success: true };
    } catch (error) {
      setCategoryEditStatus({ type: 'error', message: 'Could not save default category.' });
      return { success: false };
    }
  };

  const handleDeleteCategory = async () => {
    if (!categoryToDelete) return;
    if (categories.length <= 1) {
      setCategoryEditStatus({ type: 'error', message: 'At least one category must remain.' });
      setCategoryToDelete(null);
      return;
    }

    try {
      let generalCategory = categories.find((c) => c.name.toLowerCase() === 'general');
      let updatedCategoriesList = [...categories];

      if (!generalCategory) {
        if (categoryToDelete.name.toLowerCase() !== 'general') {
          generalCategory = {
            id: 'cat-general',
            name: 'General',
            type: 'expense'
          };
          await repository.createCategory(generalCategory);
          updatedCategoriesList.push(generalCategory);
        } else {
          generalCategory = categories.find((c) => c.id !== categoryToDelete.id);
        }
      }

      await repository.deleteCategory(categoryToDelete.id, generalCategory.id);

      setTransactions((current) => current.map((tx) => (
        tx.categoryId === categoryToDelete.id
          ? { ...tx, categoryId: generalCategory.id, categoryName: generalCategory.name }
          : tx
      )));

      setBudgetHistory((current) => current.map((entry) => (
        entry.categoryId === categoryToDelete.id
          ? { ...entry, categoryId: generalCategory.id }
          : entry
      )));

      setBudgets((current) => current.map((b) => (
        b.categoryId === categoryToDelete.id
          ? { ...b, categoryId: generalCategory.id }
          : b
      )));

      const remainingCategories = updatedCategoriesList.filter((category) => category.id !== categoryToDelete.id);
      setCategories(remainingCategories);

      if (selectedCategoryId === categoryToDelete.id) {
        setSelectedCategoryId(null);
        setCategoryNameDraft('');
      }

      if (preferences?.defaultCategoryId === categoryToDelete.id) {
        const nextPreferences = {
          ...(preferences || { id: 'app', lightMode: true, currency: 'PKR' }),
          defaultCategoryId: generalCategory.id,
          categoryOrder: remainingCategories.map((c) => c.id)
        };
        await repository.savePreferences(nextPreferences);
        setPreferences(nextPreferences);
      } else if (preferences?.categoryOrder) {
        const nextPreferences = {
          ...preferences,
          categoryOrder: remainingCategories.map((c) => c.id)
        };
        await repository.savePreferences(nextPreferences);
        setPreferences(nextPreferences);
      }

      setCategoryEditStatus({
        type: 'success',
        message: `Category deleted. Transactions using it were moved to ${generalCategory.name}.`
      });
      setCategoryToDelete(null);
    } catch (error) {
      setCategoryEditStatus({ type: 'error', message: 'Could not remove the category. Please try again.' });
      setCategoryToDelete(null);
    }
  };

  const openBudgetTypes = (type = null) => {
    setSelectedBudgetTypeId(type?.id || null);
    setBudgetTypeNameDraft(type?.name || '');
    setBudgetTypeInput('');
    setBudgetTypeEditStatus({ type: 'idle', message: '' });
    setTab('budget-types');
  };

  const handleSelectBudgetType = (type) => {
    setSelectedBudgetTypeId(type.id);
    setBudgetTypeNameDraft(type.name);
    setBudgetTypeEditStatus({ type: 'idle', message: '' });
  };

  const handleAddBudgetType = async () => {
    const trimmed = budgetTypeInput.trim();
    if (!trimmed) {
      setBudgetTypeEditStatus({ type: 'error', message: 'Enter a budget type name.' });
      return;
    }
    if (budgetTypes.some((bt) => bt.name.toLocaleLowerCase() === trimmed.toLocaleLowerCase())) {
      setBudgetTypeEditStatus({ type: 'error', message: 'A budget type with this name already exists.' });
      return;
    }

    const uniqueSuffix = globalThis.crypto?.randomUUID?.().slice(0, 8) || Math.random().toString(36).slice(2, 8);
    const newType = {
      id: `bt-${Date.now()}-${uniqueSuffix}`,
      name: trimmed
    };
    const nextList = [...budgetTypes, newType];
    try {
      const nextPreferences = {
        ...(preferences || { id: 'app', lightMode: true, currency: 'PKR' }),
        budgetTypes: nextList
      };
      await repository.savePreferences(nextPreferences);
      setPreferences(nextPreferences);
      setBudgetTypes(nextList);
      setSelectedBudgetTypeId(newType.id);
      setBudgetTypeNameDraft(newType.name);
      setBudgetTypeInput('');
      setBudgetTypeEditStatus({ type: 'success', message: 'Budget type added.' });
    } catch (error) {
      setBudgetTypeEditStatus({ type: 'error', message: 'Could not add budget type. Please try again.' });
    }
  };

  const handleSaveBudgetType = async (event) => {
    if (event?.preventDefault) event.preventDefault();
    const typeName = budgetTypeNameDraft.trim();
    if (!selectedBudgetTypeId || !typeName) {
      setBudgetTypeEditStatus({ type: 'error', message: 'Enter a budget type name before saving.' });
      return;
    }
    if (budgetTypes.some((bt) => (
      bt.id !== selectedBudgetTypeId &&
      bt.name.toLocaleLowerCase() === typeName.toLocaleLowerCase()
    ))) {
      setBudgetTypeEditStatus({ type: 'error', message: 'A budget type with this name already exists.' });
      return;
    }

    const oldItem = budgetTypes.find((bt) => bt.id === selectedBudgetTypeId);
    const oldName = oldItem?.name;
    const nextList = budgetTypes.map((bt) => (
      bt.id === selectedBudgetTypeId ? { ...bt, name: typeName } : bt
    ));
    try {
      const nextPreferences = {
        ...(preferences || { id: 'app', lightMode: true, currency: 'PKR' }),
        budgetTypes: nextList
      };
      await repository.savePreferences(nextPreferences);
      setPreferences(nextPreferences);
      setBudgetTypes(nextList);
      if (budgetForm.budgetCategory === oldName) {
        setBudgetForm((current) => ({ ...current, budgetCategory: typeName }));
      }
      setSelectedBudgetTypeId(null);
      setBudgetTypeNameDraft('');
      setBudgetTypeEditStatus({ type: 'success', message: 'Budget type updated.' });
    } catch (error) {
      setBudgetTypeEditStatus({ type: 'error', message: 'Could not update budget type. Please try again.' });
    }
  };

  const handleSaveDefaultBudgetType = async (budgetTypeId) => {
    const nextPreferences = {
      ...(preferences || { id: 'app', lightMode: true, currency: 'PKR' }),
      defaultBudgetTypeId: budgetTypeId
    };
    try {
      await repository.savePreferences(nextPreferences);
      setPreferences(nextPreferences);
      const chosen = budgetTypes.find((b) => b.id === budgetTypeId);
      if (chosen) {
        setBudgetForm((current) => ({ ...current, budgetCategory: chosen.name }));
      }
      setBudgetTypeEditStatus({ type: 'success', message: 'Default budget type updated.' });
      return { success: true };
    } catch (error) {
      setBudgetTypeEditStatus({ type: 'error', message: 'Could not save default budget type.' });
      return { success: false };
    }
  };

  const handleDeleteBudgetType = async () => {
    if (!budgetTypeToDelete) return;
    if (budgetTypes.length <= 1) {
      setBudgetTypeEditStatus({ type: 'error', message: 'At least one budget type must remain.' });
      setBudgetTypeToDelete(null);
      return;
    }

    try {
      let generalBudgetType = budgetTypes.find((bt) => bt.name.toLowerCase() === 'general');
      let updatedBudgetTypes = [...budgetTypes];

      if (!generalBudgetType) {
        if (budgetTypeToDelete.name.toLowerCase() !== 'general') {
          generalBudgetType = {
            id: 'bt-general',
            name: 'General'
          };
          updatedBudgetTypes.push(generalBudgetType);
        } else {
          generalBudgetType = budgetTypes.find((bt) => bt.id !== budgetTypeToDelete.id);
        }
      }

      if (repository.reassignBudgetCategory) {
        await repository.reassignBudgetCategory(budgetTypeToDelete.name, generalBudgetType.name);
      }

      setBudgetHistory((current) => current.map((entry) => (
        entry.budgetCategory === budgetTypeToDelete.name
          ? { ...entry, budgetCategory: generalBudgetType.name }
          : entry
      )));

      if (budgetForm.budgetCategory === budgetTypeToDelete.name) {
        setBudgetForm((current) => ({ ...current, budgetCategory: generalBudgetType.name }));
      }

      const nextList = updatedBudgetTypes.filter((bt) => bt.id !== budgetTypeToDelete.id);
      setBudgetTypes(nextList);

      const nextPreferences = {
        ...(preferences || { id: 'app', lightMode: true, currency: 'PKR' }),
        budgetTypes: nextList,
        defaultBudgetTypeId: preferences?.defaultBudgetTypeId === budgetTypeToDelete.id
          ? generalBudgetType.id
          : preferences?.defaultBudgetTypeId
      };

      await repository.savePreferences(nextPreferences);
      setPreferences(nextPreferences);

      if (selectedBudgetTypeId === budgetTypeToDelete.id) {
        setSelectedBudgetTypeId(null);
        setBudgetTypeNameDraft('');
      }

      setBudgetTypeEditStatus({
        type: 'success',
        message: `Budget type deleted. Associated budgets were moved to ${generalBudgetType.name}.`
      });
      setBudgetTypeToDelete(null);
    } catch (error) {
      setBudgetTypeEditStatus({ type: 'error', message: 'Could not remove budget type. Please try again.' });
      setBudgetTypeToDelete(null);
    }
  };

  const handleReorderCategories = async (newOrder) => {
    setCategories(newOrder);
    try {
      const nextPreferences = {
        ...(preferences || { id: 'app', lightMode: true, currency: 'PKR' }),
        categoryOrder: newOrder.map((c) => c.id)
      };
      await repository.savePreferences(nextPreferences);
      setPreferences(nextPreferences);
    } catch (error) {
      console.error('Failed to save category order', error);
    }
  };

  const handleReorderPaymentMethods = async (newOrder) => {
    setPaymentMethods(newOrder);
    try {
      const nextPreferences = {
        ...(preferences || { id: 'app', lightMode: true, currency: 'PKR' }),
        paymentMethodOrder: newOrder.map((m) => m.id)
      };
      await repository.savePreferences(nextPreferences);
      setPreferences(nextPreferences);
    } catch (error) {
      console.error('Failed to save payment method order', error);
    }
  };

  const handleReorderBudgetTypes = async (newOrder) => {
    setBudgetTypes(newOrder);
    try {
      const nextPreferences = {
        ...(preferences || { id: 'app', lightMode: true, currency: 'PKR' }),
        budgetTypes: newOrder
      };
      await repository.savePreferences(nextPreferences);
      setPreferences(nextPreferences);
    } catch (error) {
      console.error('Failed to save budget types order', error);
    }
  };

  const handleExport = async ({ includeNotes = true } = {}) => {
    try {
      const payload = await repository.exportBackupPayload({ includeNotes });
      const blob = new Blob([payload], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `pws-backup-${getLocalDateString()}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
      setStatus({ type: 'success', message: 'JSON backup exported successfully.' });
    } catch (error) {
      setStatus({ type: 'error', message: 'Could not export your backup. Please try again.' });
    }
  };

  const handleExportCsv = () => {
    try {
      const escapeCsv = (value) => {
        const text = String(value ?? '');
        return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
      };
      const headers = ['Date', 'Title', 'Category', 'Payment Method', 'Amount', 'Currency', 'Notes'];
      const activeCurrency = (preferences?.currency || 'PKR').toUpperCase();
      const rows = [...transactions]
        .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
        .map((tx) => [
          tx.date || '',
          tx.title || 'Expense',
          categoryMap[tx.categoryId]?.name || 'Other',
          paymentMap[tx.paymentMethodId]?.name || 'Cash',
          Number(tx.amount || 0).toFixed(2),
          activeCurrency,
          tx.notes || ''
        ].map(escapeCsv).join(','));
      const csvContent = [headers.join(','), ...rows].join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `pws-transactions-${getLocalDateString()}.csv`;
      anchor.click();
      URL.revokeObjectURL(url);
      setStatus({ type: 'success', message: 'CSV ledger exported successfully.' });
    } catch (error) {
      setStatus({ type: 'error', message: 'Could not export your CSV ledger. Please try again.' });
    }
  };

  const handleExportPdf = async () => {
    try {
      const { exportFinancialReportPdf } = await import('../services/pdfExport');
      exportFinancialReportPdf({
        transactions,
        budgets,
        totalBudgetPaisa,
        categoryMap,
        paymentMap,
        preferences
      });
      setStatus({ type: 'success', message: 'PDF statement exported successfully.' });
    } catch (error) {
      console.error('Failed to export PDF:', error);
      setStatus({ type: 'error', message: 'Could not export your PDF statement. Please try again.' });
    }
  };

  const handleRestoreFileChange = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setRestoreCandidate(null);
    setMigrationReport(null);
    setIsPreparingRestore(true);
    try {
      const text = await file.text();
      const restoreData = parseBackupPayload(text);

      setRestoreCandidate({
        fileName: file.name,
        fileDate: formatDate(new Date(file.lastModified), preferences?.dateFormat),
        backupText: text,
        restoreData
      });
      setShowRestoreConfirm(true);
      setStatus({ type: 'idle', message: '' });
    } catch (error) {
      setStatus({ type: 'error', message: 'The selected file is not a valid PFA backup.' });
    } finally {
      setIsPreparingRestore(false);
      event.target.value = '';
    }
  };

  const handleConfirmRestore = async () => {
    if (!restoreCandidate) return;
    const { restoreData, backupText } = restoreCandidate;
    let previousNotes = null;
    let notesReplaced = false;

    try {
      if (Array.isArray(restoreData.notes)) {
        previousNotes = notesRepository.exportBackupData();
        notesRepository.replaceBackupData(restoreData);
        notesReplaced = true;
      }
      const restoreResult = await repository.restoreBackup(restoreData, {
        replaceExisting: true,
        sourceText: backupText
      });
      setMigrationReport(restoreResult?.migrationVerification || null);
      const refreshed = await loadData();
      if (!refreshed) {
        setStatus({
          type: 'error',
          message: 'Backup was restored, but the app could not reload the data. Restart the app to refresh it.'
        });
        return;
      }
      const notices = [...restoreData.warnings];
      if (!Array.isArray(restoreData.notes)) {
        notices.push('This older backup has no Notes data; existing local Notes were left unchanged.');
      }
      if (restoreData.skippedIncomeCount) {
        notices.push(`${restoreData.skippedIncomeCount} income transaction(s) were not imported.`);
      }
      setStatus({
        type: 'success',
        message: notices.length
          ? `Backup restored. ${notices.join(' ')}`
          : 'Backup restored successfully.'
      });
    } catch (error) {
      if (notesReplaced && previousNotes) {
        try {
          notesRepository.replaceBackupData(previousNotes);
        } catch (rollbackError) {
          error.message = `${error.message || 'Restore failed.'} Notes could not be rolled back: ${rollbackError.message || 'storage error'}`;
        }
      }
      setMigrationReport(error?.verificationReport || null);
      setStatus({
        type: 'error',
        message: error?.message || 'Could not restore the selected backup. Your current data was not changed.'
      });
    } finally {
      setShowRestoreConfirm(false);
    }
  };

  const openTransactionDetail = (transaction) => {
    setSelectedTransaction({ ...transaction, returnTab: tab });
    setShowDeleteConfirm(false);
    setTab('transaction-detail');
  };

  const openAddExpense = () => {
    setEditingTransactionId(null);
    setSelectedTransaction(null);
    const expenseCategory = preferences?.defaultCategoryId ||
      categories.find((category) => category.name === 'Other')?.id || categories[0]?.id || defaultCategories[0].id;
    const cashMethod = preferences?.defaultPaymentMethodId ||
      paymentMethods.find((method) => method.name === 'Cash')?.id || paymentMethods[0]?.id || defaultPaymentMethods[0].id;
    setForm({
      ...initialForm,
      categoryId: expenseCategory,
      paymentMethodId: cashMethod
    });
    setTab('add-transaction');
  };

  const openTransactionEditor = () => {
    if (!selectedTransaction) return;
    setEditingTransactionId(selectedTransaction.id);
    setForm({
      ...initialForm,
      title: selectedTransaction.title || '',
      amount: String(selectedTransaction.amount || ''),
      categoryId: selectedTransaction.categoryId,
      paymentMethodId: selectedTransaction.paymentMethodId,
      date: selectedTransaction.date || getLocalDateString(),
      notes: selectedTransaction.notes || ''
    });
    setTab('add-transaction');
  };

  return {
    tab,
    setTab,
    isLoading,
    setIsLoading,
    preferences,
    setPreferences,
    status,
    setStatus,
    loadData,
    repository,
    onboardingName,
    setOnboardingName,
    handleContinueOnboarding,
    editingTransactionId,
    setEditingTransactionId,
    form,
    setForm,
    handleInputChange,
    handleSubmit,
    categories,
    setCategories,
    paymentMethods,
    setPaymentMethods,
    selectedTransaction,
    setSelectedTransaction,
    categoryMap,
    paymentMap,
    showDeleteConfirm,
    setShowDeleteConfirm,
    openAddBudget,
    openBudgetHistoryEditor,
    openTransactionEditor,
    handleDelete,
    selectedCategoryId,
    setSelectedCategoryId,
    categoryNameDraft,
    setCategoryNameDraft,
    categoryEditStatus,
    setCategoryEditStatus,
    showAddCategoryForm,
    setShowAddCategoryForm,
    categoryInput,
    setCategoryInput,
    categoryToDelete,
    setCategoryToDelete,
    handleSelectCategory,
    handleSaveCategory,
    handleAddCategory,
    handleDeleteCategory,
    selectedPaymentMethodId,
    setSelectedPaymentMethodId,
    paymentMethodNameDraft,
    setPaymentMethodNameDraft,
    paymentMethodEditStatus,
    setPaymentMethodEditStatus,
    showAddPaymentMethodForm,
    setShowAddPaymentMethodForm,
    methodInput,
    setMethodInput,
    paymentMethodToDelete,
    setPaymentMethodToDelete,
    handleSelectPaymentMethod,
    handleSavePaymentMethod,
    handleAddMethod,
    handleDeletePaymentMethod,
    preferenceDateFormatDraft,
    setPreferenceDateFormatDraft,
    preferenceNotificationsDraft,
    setPreferenceNotificationsDraft,
    preferenceSaveStatus,
    setPreferenceSaveStatus,
    handleSavePreferences,
    handleExport,
    handleExportCsv,
    handleExportPdf,
    fileInputRef,
    restoreCandidate,
    setRestoreCandidate,
    migrationReport,
    setMigrationReport,
    showRestoreConfirm,
    setShowRestoreConfirm,
    isPreparingRestore,
    setIsPreparingRestore,
    handleRestoreFileChange,
    handleConfirmRestore,
    focusBudgetAnalysis,
    setFocusBudgetAnalysis,
    budgets,
    setBudgets,
    totalBudgetPaisa,
    dashboardFinance,
    displayedBudget: dashboardFinance.displayedBudget,
    availableBalance: dashboardFinance.remainingBudget,
    transactions,
    setTransactions,
    weeklySpending,
    transactionHistory,
    openAddExpense,
    openTransactionDetail,
    monthlyExpense,
    monthlyExpenseTrend,
    monthlyBudgetTrend,
    categoryTotals,
    paymentMethodTotals,
    budgetAnalysisRef,
    budgetFormRef,
    budgetForm,
    setBudgetForm,
    editingBudgetHistoryId,
    setEditingBudgetHistoryId,
    budgetHistory,
    setBudgetHistory,
    handleBudgetFormChange,
    handleSaveBudget,
    openAccount,
    openPaymentMethods,
    openBudgetTypes,
    openPreferences,
    budgetTypes,
    setBudgetTypes,
    selectedBudgetTypeId,
    setSelectedBudgetTypeId,
    budgetTypeNameDraft,
    setBudgetTypeNameDraft,
    budgetTypeEditStatus,
    setBudgetTypeEditStatus,
    budgetTypeInput,
    setBudgetTypeInput,
    budgetTypeToDelete,
    setBudgetTypeToDelete,
    handleSelectBudgetType,
    handleAddBudgetType,
    handleSaveBudgetType,
    handleSaveDefaultBudgetType,
    handleDeleteBudgetType,
    handleSaveCurrency,
    handleSaveLanguage,
    handleSaveAppearance,
    handleSaveDateFormat,
    handleSaveNotifications,
    handleSaveDefaultCategory,
    handleSaveDefaultPaymentMethod,
    handleReorderCategories,
    handleReorderPaymentMethods,
    handleReorderBudgetTypes
  };
}
