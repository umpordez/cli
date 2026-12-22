import { useTranslation } from 'react-i18next';
import { ErrorState } from '@/components/page';

/**
 * What a layout shows in place of a page that broke while drawing, or
 * that failed to download (a new version went out with the tab open).
 * Loading the app again fixes the second and is worth trying on the
 * first. React Router already logged the error.
 */
export function RouteError() {
    const { t } = useTranslation();
    return (
        <ErrorState
            title={t('errors.pageBroke')}
            onRetry={() => window.location.reload()}
        />
    );
}
