import { useI18n } from '../../i18n';

export function StatusMessage({ type = 'idle', message = '', className = 'status' }) {
  const { t } = useI18n();
  if (!message) return null;
  return (
    <p className={`${className} ${type}`} role={type === 'error' ? 'alert' : 'status'}>
      {t(message)}
    </p>
  );
}
