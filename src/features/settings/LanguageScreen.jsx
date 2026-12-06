import { useState } from 'react';
import { Check } from 'lucide-react';
import { BackHeader, StatusMessage } from '../../components/ui';
import { defaultLanguageCode, supportedLanguages } from '../../data/languages';
import { setLanguage, useI18n } from '../../i18n';

export function LanguageScreen({
  currentLanguage = defaultLanguageCode,
  onSelectLanguage,
  onBack
}) {
  const { t } = useI18n();
  const [selected, setSelected] = useState(
    supportedLanguages.some((language) => language.code === currentLanguage)
      ? currentLanguage
      : defaultLanguageCode
  );
  const [status, setStatus] = useState({ type: 'idle', message: '' });

  const handleSelect = async (language) => {
    const result = await onSelectLanguage(language.code);
    if (result?.error) {
      setStatus({ type: 'error', message: result.error });
      return;
    }

    setLanguage(language.code);
    setSelected(language.code);
    setStatus({
      type: 'success',
      message: t('Language preference saved: {name}.', { name: t(language.name) })
    });
  };

  return (
    <main className="account-shell">
      <BackHeader title="Language" onBack={onBack} backLabel="Back to More" />

      <section className="language-screen-content">
        <p className="language-screen-note">
          {t('Choose your preferred language. The interface will update immediately.')}
        </p>

        <div className="language-list" role="radiogroup" aria-label={t('Available languages')}>
          {supportedLanguages.map((language) => {
            const isSelected = selected === language.code;
            return (
              <button
                key={language.code}
                type="button"
                className={`language-item-row ${isSelected ? 'is-selected' : ''}`}
                onClick={() => handleSelect(language)}
                role="radio"
                aria-checked={isSelected}
              >
                <div className="language-item-main">
                  <div className="language-info">
                    <strong className="language-name">{t(language.name)}</strong>
                    <span
                      className="language-native-name"
                      lang={language.code}
                      dir={language.code === 'ur' ? 'rtl' : 'ltr'}
                    >
                      {language.code === defaultLanguageCode ? t('Default app language') : language.nativeName}
                    </span>
                  </div>
                </div>
                {isSelected ? (
                  <span className="language-selected-indicator" aria-hidden="true">
                    <Check size={18} strokeWidth={2.6} />
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        <StatusMessage type={status.type} message={status.message} />
      </section>
    </main>
  );
}
