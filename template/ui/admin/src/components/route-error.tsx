import { useTranslation } from 'react-i18next';
import { ErrorState } from '@/components/page';

export function RouteError() {
    const { t } = useTranslation();
    return (
        <ErrorState
            title={t('errors.pageBroke')}
            onRetry={() => window.location.reload()}
        />
    );
}
