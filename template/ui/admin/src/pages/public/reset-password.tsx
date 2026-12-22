import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Field } from '@/components/field';
import { Spinner } from '@/components/spinner';
import fetchApi, { fieldErrors } from '@/lib/fetch-api';
import { AuthPage, TextLink } from './auth-page';

export default function ResetPasswordPage() {
    const { t } = useTranslation();
    const { token } = useParams();
    const navigate = useNavigate();
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [mismatch, setMismatch] = useState(false);

    // Fails when the token is unknown, used or expired.
    const check = useQuery({
        queryKey: ['reset-password', token],
        queryFn: () => fetchApi(`reset-password/${token}`),
        retry: false
    });
    const reset = useMutation({
        mutationFn: () =>
            fetchApi(`reset-password/${token}`, { password }, 'POST'),
        onSuccess: () => {
            toast.success(t('reset.success'));
            navigate('/login');
        }
    });

    function handleSubmit() {
        setMismatch(password !== confirm);
        if (password === confirm) {
            reset.mutate();
        }
    }

    if (check.isPending) {
        return <Spinner />;
    }

    if (check.isError) {
        return (
            <AuthPage
                title={t('reset.invalidTitle')}
                subtitle={t('reset.invalidBody')}
                footer={(
                    <TextLink to="/forgot-password">{t('reset.requestNew')}</TextLink>
                )}
            />
        );
    }

    return (
        <AuthPage
            title={t('reset.title')}
            subtitle={t('reset.subtitle')}
            submit={t(reset.isPending ? 'common.saving' : 'reset.submit')}
            loading={reset.isPending}
            onSubmit={handleSubmit}
        >
            <Field
                label={t('reset.newPassword')}
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                hint={t('common.passwordHint')}
                error={fieldErrors(reset.error).password}
                minLength={6}
                required
            />
            <Field
                label={t('reset.confirmPassword')}
                type="password"
                autoComplete="new-password"
                value={confirm}
                onChange={e => setConfirm(e.target.value)}
                error={mismatch && t('reset.mismatch')}
                minLength={6}
                required
            />
        </AuthPage>
    );
}
