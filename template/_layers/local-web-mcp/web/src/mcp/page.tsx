import { Copy } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { PageHeader, Section, Tag } from '@/components/page';
import { Button } from '@/components/ui/button';
import type { McpInfo } from '@shared/mcp';
import type { Messages } from './i18n/locales/index';
import { useMcp } from './use-mcp';

const COMMAND = '{{PROJECT_SLUG}} mcp';
const APP_CONFIG = JSON.stringify({
    mcpServers: {
        '{{PROJECT_SLUG}}': { command: '{{PROJECT_SLUG}}', args: ['mcp'] }
    }
}, null, 2);

export default function McpPage() {
    const { t } = useTranslation();
    const { data: mcp } = useMcp();

    return (
        <div className="space-y-6">
            <PageHeader title={t('mcp.title')} subtitle={t('mcp.about')} />
            <Section title={t('mcp.command')} subtitle={t('mcp.commandHint')}>
                <div className="space-y-3">
                    <Code text={APP_CONFIG} />
                    <p className="text-sm text-muted-foreground">{t('mcp.commandOnly')}</p>
                    <Code text={COMMAND} />
                    <p className="text-sm text-muted-foreground">{t('mcp.commandNeeds')}</p>
                </div>
            </Section>
            {mcp && <Address mcp={mcp} />}
            {mcp && <Tools tools={mcp.tools} />}
        </div>
    );
}

function Address({ mcp: { port, up } }: { mcp: McpInfo }) {
    const { t } = useTranslation();
    return (
        <Section
            title={t('mcp.address')}
            subtitle={t(up ? 'mcp.upHint' : 'mcp.downHint')}
            action={<Tag tone={up ? 'good' : 'quiet'}>{t(up ? 'mcp.up' : 'mcp.down')}</Tag>}
        >
            <div className="space-y-3">
                <Code text={up ? `http://127.0.0.1:${port}/mcp` : `${COMMAND} --http`} />
                <p className="text-sm text-muted-foreground">{t('mcp.onlyHere')}</p>
            </div>
        </Section>
    );
}

function Tools({ tools }: Pick<McpInfo, 'tools'>) {
    const { t } = useTranslation();
    return (
        <Section title={t('mcp.can', { count: tools.length })} subtitle={t('mcp.canHint')}>
            <ul className="divide-y text-sm">
                {tools.map(({ name, changes }) => (
                    <li key={name} className="flex items-baseline gap-3 py-1.5">
                        <span className="min-w-0 flex-1">
                            {t(`mcp.tools.${name as keyof Messages['tools']}`, {
                                defaultValue: name
                            })}
                            {' '}
                            <code className="whitespace-nowrap text-xs text-muted-foreground">
                                {name}
                            </code>
                        </span>
                        <Tag tone={changes ? 'action' : 'quiet'}>
                            {t(changes ? 'mcp.changes' : 'mcp.reads')}
                        </Tag>
                    </li>
                ))}
            </ul>
        </Section>
    );
}

function Code({ text }: { text: string }) {
    const { t } = useTranslation();

    async function copyText() {
        try {
            await navigator.clipboard.writeText(text);
            toast.success(t('mcp.copied'));
        } catch (err) {
            console.error('[mcp] copy failed', err);
            toast.error(t('mcp.copyFailed'));
        }
    }

    return (
        <div className="flex items-start gap-2 rounded-md bg-muted p-3">
            <pre className="min-w-0 flex-1 overflow-x-auto text-xs leading-relaxed">
                <code>{text}</code>
            </pre>
            <Button
                type="button"
                size="sm"
                variant="outline"
                aria-label={`${t('mcp.copy')}: ${text}`}
                onClick={() => void copyText()}
            >
                <Copy />
                {t('mcp.copy')}
            </Button>
        </div>
    );
}
