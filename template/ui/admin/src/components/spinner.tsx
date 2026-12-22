import { useTranslation } from 'react-i18next';

/** Whole screen: the app, or who is signed in, is still loading. */
export function Spinner() {
    const { t } = useTranslation();
    return (
        <div role="status" className="min-h-screen flex items-center justify-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
            <span className="sr-only">{t('common.loading')}</span>
        </div>
    );
}

/** Thin line at the top while the next page downloads. */
export function LoadingBar() {
    const { t } = useTranslation();
    return (
        <div
            role="status"
            aria-label={t('common.loading')}
            className="fixed inset-x-0 top-0 z-50 h-0.5 bg-primary animate-pulse"
        />
    );
}
