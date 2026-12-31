import { useState } from "react";
import {
    format,
    startOfDay,
    endOfDay,
    startOfWeek,
    endOfWeek,
    startOfMonth,
    endOfMonth,
    subDays,
    subWeeks,
    subMonths
} from "date-fns";
import type { Locale } from "date-fns/locale";
import type { TFunction } from "i18next";
import { Calendar as CalendarIcon } from "lucide-react";
import type { DateRange } from "react-day-picker";

import { useTranslation } from "react-i18next";

import { useDateLocale } from "@/i18n/date-locale";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
    Popover,
    PopoverContent,
    PopoverTrigger
} from "@/components/ui/popover";

export interface DateRangeShortcut {
    label: string;
    range: DateRange;
}

interface DateRangePickerProps {
    value?: DateRange | undefined;
    onChange?: (date: DateRange | undefined) => void;
    className?: string;
    placeholder?: string;
    shortcuts?: DateRangeShortcut[];
}

function defaultShortcuts(
    t: TFunction,
    locale: Locale
): DateRangeShortcut[] {
    const today = new Date();
    const yesterday = subDays(today, 1);
    return [
        {
            label: t("datePicker.today"),
            range: { from: startOfDay(today), to: endOfDay(today) }
        },
        {
            label: t("datePicker.yesterday"),
            range: { from: startOfDay(yesterday), to: endOfDay(yesterday) }
        },
        {
            label: t("datePicker.thisWeek"),
            range: {
                from: startOfWeek(today, { locale }),
                to: endOfWeek(today, { locale })
            }
        },
        {
            label: t("datePicker.lastWeek"),
            range: {
                from: startOfWeek(subWeeks(today, 1), { locale }),
                to: endOfWeek(subWeeks(today, 1), { locale })
            }
        },
        {
            label: t("datePicker.thisMonth"),
            range: { from: startOfMonth(today), to: endOfMonth(today) }
        },
        {
            label: t("datePicker.lastMonth"),
            range: {
                from: startOfMonth(subMonths(today, 1)),
                to: endOfMonth(subMonths(today, 1))
            }
        },
        {
            label: t("datePicker.last3Months"),
            range: {
                from: startOfMonth(subMonths(today, 2)),
                to: endOfDay(today)
            }
        }
    ];
}

function rangeText({ from, to }: DateRange, locale: Locale): string {
    if (!from) {
        return "";
    }
    return to
        ? `${format(from, "P", { locale })} - ${format(to, "P", { locale })}`
        : format(from, "PPP", { locale });
}

export function DateRangePicker({
    value,
    onChange,
    className,
    placeholder,
    shortcuts
}: DateRangePickerProps) {
    const { t } = useTranslation();
    const locale = useDateLocale();
    const [open, setOpen] = useState(false);
    const [tempRange, setTempRange] = useState<DateRange | undefined>(value);
    const firstMonth = tempRange?.from || value?.from;

    function handleOpenChange(isOpen: boolean) {
        if (isOpen) {
            setTempRange(value);
        }
        setOpen(isOpen);
    }

    function applyRange(range: DateRange | undefined) {
        setTempRange(range);
        onChange?.(range);
        setOpen(false);
    }

    return (
        <div className={cn("grid gap-2", className)}>
            <Popover open={open} onOpenChange={handleOpenChange}>
                <PopoverTrigger asChild>
                    <Button
                        id="date"
                        variant="outline"
                        className={cn(
                            "w-full sm:w-[280px] justify-start text-left font-normal",
                            !value && "text-muted-foreground"
                        )}
                    >
                        <CalendarIcon className="mr-2 h-4 w-4 shrink-0" />
                        <span className="truncate">
                            {(value && rangeText(value, locale))
                                || placeholder
                                || t("datePicker.pickRange")}
                        </span>
                    </Button>
                </PopoverTrigger>
                <PopoverContent
                    className="w-auto p-0 max-w-[calc(100vw-2rem)]"
                    align="center"
                    sideOffset={8}
                >
                    <div className="flex flex-col max-h-[80vh] overflow-y-auto">
                        <div className="p-3 border-b">
                            <div className="flex flex-wrap gap-1.5">
                                {(shortcuts || defaultShortcuts(t, locale)).map(shortcut => (
                                    <Button
                                        key={shortcut.label}
                                        variant="outline"
                                        size="sm"
                                        className="text-xs h-7 px-2.5"
                                        onClick={() => setTempRange(shortcut.range)}
                                    >
                                        {shortcut.label}
                                    </Button>
                                ))}
                            </div>
                        </div>
                        <div>
                            <Calendar
                                mode="range"
                                {...firstMonth && { defaultMonth: firstMonth }}
                                selected={tempRange}
                                onSelect={setTempRange}
                                numberOfMonths={2}
                                className="p-2 sm:p-3"
                            />
                            <div className="p-3 border-t flex justify-between">
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => applyRange(undefined)}
                                >
                                    {t("datePicker.clear")}
                                </Button>
                                <Button
                                    size="sm"
                                    onClick={() => applyRange(tempRange)}
                                    disabled={!tempRange?.from || !tempRange?.to}
                                >
                                    {t("datePicker.apply")}
                                </Button>
                            </div>
                        </div>
                    </div>
                </PopoverContent>
            </Popover>
        </div>
    );
}
