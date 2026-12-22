import { useParams } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import fetchApi from '@/lib/fetch-api';
import { AuthPage, TextLink } from './auth-page';

export default function VerifyEmailPage() {
    const { t } = useTranslation();
    const { token } = useParams();
    const verify = useMutation({
        mutationFn: () => fetchApi(`verify-email/${token}`, null, 'POST')
    });

    if (verify.isSuccess || verify.isError) {
        const state = verify.isSuccess ? 'done' : 'invalid';
        return (
            <AuthPage
                title={t(`verify.${state}Title`)}
                subtitle={t(`verify.${state}Body`)}
                footer={<TextLink to="/">{t('verify.continue')}</TextLink>}
            />
        );
    }

    return (
        <AuthPage
            title={t('verify.title')}
            subtitle={t('verify.subtitle')}
            submit={t('verify.submit')}
            loading={verify.isPending}
            onSubmit={() => verify.mutate()}
        />
    );
}
