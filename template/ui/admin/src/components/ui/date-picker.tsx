import { useState } from "react";
import { format, parse, isValid } from "date-fns";
import { Calendar as CalendarIcon } from "lucide-react";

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

const DAY = "yyyy-MM-dd";

interface DatePickerProps {
    value?: string;
    onChange?: (value: string) => void;
    placeholder?: string;
    disabled?: boolean;
    className?: string;
}

export function DatePicker({
    value,
    onChange,
    placeholder,
    disabled = false,
    className
}: DatePickerProps) {
    const { t } = useTranslation();
    const locale = useDateLocale();
    const [open, setOpen] = useState(false);

    const date = parse(value ?? "", DAY, new Date());
    const selectedDate = isValid(date) ? date : undefined;

    function handleSelect(picked: Date | undefined) {
        onChange?.(picked ? format(picked, DAY) : "");
        setOpen(false);
    }

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button
                    variant="outline"
                    className={cn(
                        "w-full justify-start text-left font-normal",
                        !selectedDate && "text-muted-foreground",
                        className
                    )}
                    disabled={disabled}
                >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {selectedDate
                        ? format(selectedDate, "P", { locale })
                        : placeholder || t("datePicker.pickDate")}
                </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                    mode="single"
                    selected={selectedDate}
                    onSelect={handleSelect}
                    autoFocus
                />
            </PopoverContent>
        </Popover>
    );
}
