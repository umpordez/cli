import { useId, type ComponentProps, type ReactNode } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

interface FieldProps {
    label: ReactNode;
    /** Help under the field, always there. */
    hint?: ReactNode;
    /** What is wrong with the value; shown in place of the hint. */
    error?: ReactNode;
}

const SELECT = 'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-base md:text-sm';

// Screen readers hear the hint or the error together with the label.
function Note({ id, hint, error }: Pick<FieldProps, 'hint' | 'error'> & {
    id: string;
}) {
    if (!hint && !error) {
        return null;
    }
    return (
        <p
            id={id}
            role={error ? 'alert' : undefined}
            className={cn('text-xs', error ? 'text-destructive' : 'text-muted-foreground')}
        >
            {error || hint}
        </p>
    );
}

/** Label + input, with an optional hint and error. */
export function Field({ label, hint, error, className, ...props }:
    ComponentProps<'input'> & FieldProps
) {
    const id = useId();
    const noteId = `${id}-note`;
    return (
        <div className="space-y-2">
            <Label htmlFor={id}>{label}</Label>
            <Input
                id={id}
                aria-invalid={!!error || undefined}
                aria-describedby={hint || error ? noteId : undefined}
                className={cn(!!error && 'border-destructive', className)}
                {...props}
            />
            <Note id={noteId} hint={hint} error={error} />
        </div>
    );
}

/** Label + select, with an optional hint and error. */
export function SelectField<T extends string>({
    label, hint, error, options, value, onChange
}: FieldProps & {
    options: { value: T; label: string }[];
    value: T;
    onChange: (value: T) => void;
}) {
    const id = useId();
    const noteId = `${id}-note`;
    return (
        <div className="space-y-2">
            <Label htmlFor={id}>{label}</Label>
            <select
                id={id}
                value={value}
                onChange={e => onChange(e.target.value as T)}
                aria-invalid={!!error || undefined}
                aria-describedby={hint || error ? noteId : undefined}
                className={cn(SELECT, !!error && 'border-destructive')}
            >
                {options.map(option => (
                    <option key={option.value} value={option.value}>
                        {option.label}
                    </option>
                ))}
            </select>
            <Note id={noteId} hint={hint} error={error} />
        </div>
    );
}
