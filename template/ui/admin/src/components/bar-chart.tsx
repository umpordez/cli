import { useTranslation } from 'react-i18next';
import { Section } from '@/components/page';
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger
} from '@/components/ui/tooltip';
import type { ChartDataPoint } from '@/hooks/queries/use-dashboard';
import { formatDay } from '@/lib/utils';

/** One bar per day, last 14 days. */
export function BarChart({ data, title, unit }: {
    data: ChartDataPoint[];
    title: string;
    /** What a bar counts: 1 → "new user", 2 → "new users". */
    unit: (count: number) => string;
}) {
    const { t } = useTranslation();

    if (!data.length) {
        return null;
    }

    const max = Math.max(...data.map(d => d.count), 1);

    return (
        <Section title={title} subtitle={t('dashboard.last14Days')}>
            <div className="p-4">
                <TooltipProvider delayDuration={0}>
                    <div className="flex items-end gap-1 h-32">
                        {data.map(({ date, count }) => (
                            <Tooltip key={date}>
                                <TooltipTrigger asChild>
                                    <div
                                        role="img"
                                        tabIndex={0}
                                        aria-label={`${formatDay(date)}: ${count} ${unit(count)}`}
                                        className="flex-1 rounded-sm bg-primary transition-opacity hover:opacity-80"
                                        style={{ height: `${Math.max(count / max * 100, 4)}%` }}
                                    />
                                </TooltipTrigger>
                                <TooltipContent className="text-center">
                                    <p className="text-xs font-medium">{formatDay(date)}</p>
                                    <p className="text-lg font-bold text-primary">{count}</p>
                                    <p className="text-xs text-muted-foreground">{unit(count)}</p>
                                </TooltipContent>
                            </Tooltip>
                        ))}
                    </div>
                </TooltipProvider>
                <div className="flex gap-1 mt-2" aria-hidden="true">
                    {data.map(({ date }, i) => (
                        <p
                            key={date}
                            className="flex-1 min-w-0 whitespace-nowrap text-center text-[10px] text-muted-foreground"
                        >
                            {(i % 3 === 0 || i === data.length - 1) && formatDay(date)}
                        </p>
                    ))}
                </div>
            </div>
        </Section>
    );
}
