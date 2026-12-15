import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Field } from '@/components/field';
import fetchApi from '@/lib/fetch-api';
import { AuthPage, TextLink } from './auth-page';

export default function ForgotPasswordPage() {
    const { t } = useTranslation();
    const [email, setEmail] = useState('');
    const forgot = useMutation({
        mutationFn: () => fetchApi('forgot-password', { email }, 'POST')
    });
    const footer = <TextLink to="/login">{t('forgot.backToLogin')}</TextLink>;

    if (forgot.isSuccess) {
        return (
            <AuthPage
                title={t('forgot.sentTitle')}
                subtitle={t('forgot.sentBody')}
                footer={footer}
            />
        );
    }

    return (
        <AuthPage
            title={t('forgot.title')}
            subtitle={t('forgot.subtitle')}
            submit={t(forgot.isPending ? 'forgot.submitting' : 'forgot.submit')}
            loading={forgot.isPending}
            onSubmit={() => forgot.mutate()}
            footer={footer}
        >
            <Field
                label={t('common.email')}
                type="email"
                autoComplete="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder={t('common.emailPlaceholder')}
                required
            />
        </AuthPage>
    );
}
