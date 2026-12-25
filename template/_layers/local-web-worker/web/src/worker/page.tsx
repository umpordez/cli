import { Play } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { PageHeader, Section, Stat, Tag } from '@/components/page';
import { Button } from '@/components/ui/button';
import { useNow } from '@/hooks/use-now';
import { getCurrentLocale } from '@/i18n';
import { formatAgo } from '@/lib/utils';
import type { WorkerState } from '@shared/worker';
import { useRunWorker, useWorker } from './use-worker';

export default function WorkerPage() {
    const { t } = useTranslation();
    const { data } = useWorker();
    const run = useRunWorker();

    return (
        <div className="space-y-6">
            <PageHeader title={t('worker.title')} subtitle={t('worker.about')} />
            <Section
                title={t('worker.task')}
                subtitle={t('worker.taskAbout')}
                action={(
                    <Button
                        size="sm"
                        disabled={!data?.up || data.running || run.isPending}
                        onClick={() => run.mutate(undefined, {
                            onSuccess: () => toast.success(t('worker.asked'))
                        })}
                    >
                        <Play />
                        {t('worker.runNow')}
                    </Button>
                )}
            >
                {data && <Numbers state={data} />}
            </Section>
        </div>
    );
}

function formatIn(date: string, now: number): string {
    const minutes = Math.round((new Date(date).getTime() - now) / 60_000);
    return new Intl.RelativeTimeFormat(getCurrentLocale(), { numeric: 'auto' })
        .format(Math.max(0, minutes), 'minute');
}

function Numbers({ state }: { state: WorkerState }) {
    const { t } = useTranslation();
    const now = useNow();
    const { up, problem, running, next, run } = state;
    const idle = up ? 'worker.up' : 'worker.off';

    return (
        <div className="grid gap-6 sm:grid-cols-3">
            <Stat
                label={t('worker.state')}
                value={(
                    <Tag tone={up ? 'good' : 'quiet'}>
                        {t(running ? 'worker.running' : idle)}
                    </Tag>
                )}
                note={up
                    ? next && t('worker.next', { when: formatIn(next, now) })
                    : problem || t('worker.offHint')}
            />
            <Stat
                label={t('worker.lastRun')}
                value={run ? formatAgo(run.utc_ended_on, now) : t('worker.never')}
                note={run?.error && t('worker.failed', { error: run.error })}
            />
            <Stat
                label={t('worker.found')}
                value={run?.result
                    ? t('worker.overdue', { count: run.result.overdue })
                    : '-'}
            />
        </div>
    );
}
