import { useId, useState, type FormEvent } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { DataTable } from '@/components/data-table';
import { Field, SelectField } from '@/components/field';
import { PageHeader } from '@/components/page';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useConfirm } from '@/hooks/use-confirm';
import { useDeleteItem, useItems, useSaveItem } from '@/hooks/use-items';
import { usePagedSearch } from '@/hooks/use-paged-search';
import { cn, formatCalendarDate, formatRelativeDay } from '@/lib/utils';
import { STATUSES, type Item, type ItemInput, type Status } from '@shared/items';

const STATUS_COLORS: Record<Status, string> = {
    todo: 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300',
    doing: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300',
    done: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300'
};

export default function ItemsPage() {
    const { t } = useTranslation();
    const confirm = useConfirm();
    const paging = usePagedSearch();
    const [status, setStatus] = useState<Status>();
    const { data } = useItems({ ...paging.filters, status });
    const remove = useDeleteItem();
    // 'new' or the item being edited; null when the form is closed.
    const [editing, setEditing] = useState<Item | 'new' | null>(null);

    const all = data && Object.values(data.counts).reduce((sum, n) => sum + n, 0);

    function handleFilter(next?: Status) {
        setStatus(next);
        paging.setPage(1);
    }

    async function handleDelete({ id, name }: Item) {
        const ok = await confirm({
            title: t('items.deleteTitle'),
            description: t('items.deleteBody', { name }),
            confirmLabel: t('common.delete'),
            variant: 'destructive'
        });
        if (ok) {
            remove.mutate(id, {
                onSuccess: () => toast.success(t('items.deleted'))
            });
        }
    }

    return (
        <div className="space-y-6">
            <PageHeader title={t('items.title')}>
                <Button size="sm" onClick={() => setEditing('new')}>
                    <Plus />
                    {t('items.new')}
                </Button>
            </PageHeader>

            <div className="flex flex-wrap gap-2">
                {[undefined, ...STATUSES].map(option => (
                    <Button
                        key={option ?? 'all'}
                        size="sm"
                        variant={option === status ? 'default' : 'outline'}
                        aria-pressed={option === status}
                        onClick={() => handleFilter(option)}
                    >
                        {option ? t(`status.${option}`) : t('items.all')}
                        <span className="tabular-nums opacity-70">
                            {option ? data?.counts[option] : all}
                        </span>
                    </Button>
                ))}
            </div>

            <DataTable
                paging={paging}
                data={data}
                count={t('items.count', { count: data?.total ?? 0 })}
                searchPlaceholder={t('items.search')}
                empty={t('items.empty')}
                columns={[
                    {
                        header: t('items.name'),
                        cell: item => (
                            <>
                                <p className="font-medium">{item.name}</p>
                                <p className="text-muted-foreground text-xs line-clamp-1">
                                    {item.notes}
                                </p>
                            </>
                        )
                    },
                    {
                        header: t('items.status'),
                        className: 'w-36',
                        cell: item => <StatusSelect item={item} />
                    },
                    {
                        header: t('items.dueOn'),
                        className: 'w-32 hidden sm:table-cell',
                        cell: item => item.due_on && (
                            <span title={formatRelativeDay(item.due_on)}>
                                {formatCalendarDate(item.due_on)}
                            </span>
                        )
                    },
                    {
                        header: t('common.actions'),
                        className: 'w-24 text-right',
                        cell: item => (
                            <div className="flex justify-end gap-1">
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    title={t('common.edit')}
                                    onClick={() => setEditing(item)}
                                >
                                    <Pencil />
                                </Button>
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    className="text-destructive"
                                    title={t('common.delete')}
                                    onClick={() => handleDelete(item)}
                                >
                                    <Trash2 />
                                </Button>
                            </div>
                        )
                    }
                ]}
            />

            <Dialog open={!!editing} onOpenChange={() => setEditing(null)}>
                {editing && (
                    <ItemForm
                        item={editing === 'new' ? undefined : editing}
                        onClose={() => setEditing(null)}
                    />
                )}
            </Dialog>
        </div>
    );
}

/** Changes the status right in the table. */
function StatusSelect({ item }: { item: Item }) {
    const { t } = useTranslation();
    const save = useSaveItem();
    return (
        <select
            aria-label={t('items.status')}
            value={item.status}
            disabled={save.isPending}
            onChange={e => save.mutate({
                id: item.id, status: e.target.value as Status
            })}
            className={cn('rounded-full px-2 py-1 text-xs font-medium', STATUS_COLORS[item.status])}
        >
            {STATUSES.map(status => (
                <option key={status} value={status}>
                    {t(`status.${status}`)}
                </option>
            ))}
        </select>
    );
}

const EMPTY: ItemInput = {
    name: '', status: STATUSES[0], notes: '', due_on: null
};

// Mounts with its dialog, so it always starts clean.
function ItemForm({ item, onClose }: { item?: Item; onClose: () => void }) {
    const { t } = useTranslation();
    const notesId = useId();
    const save = useSaveItem();
    const [values, setValues] = useState<ItemInput>(() => {
        const { name, status, notes, due_on } = item ?? EMPTY;
        return { name, status, notes, due_on };
    });
    const change = (changes: Partial<ItemInput>) =>
        setValues(current => ({ ...current, ...changes }));

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        save.mutate({ id: item?.id, ...values }, {
            onSuccess: () => {
                toast.success(t('items.saved'));
                onClose();
            }
        });
    }

    return (
        <DialogContent className="max-w-md" aria-describedby={undefined}>
            <DialogHeader>
                <DialogTitle>{t(item ? 'items.edit' : 'items.new')}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
                <Field
                    label={t('items.name')}
                    value={values.name}
                    onChange={e => change({ name: e.target.value })}
                    maxLength={200}
                    required
                    autoFocus
                />
                <div className="grid grid-cols-2 gap-4">
                    <SelectField
                        label={t('items.status')}
                        value={values.status}
                        onChange={status => change({ status })}
                        options={STATUSES.map(status => ({
                            value: status, label: t(`status.${status}`)
                        }))}
                    />
                    <Field
                        label={t('items.dueOn')}
                        type="date"
                        value={values.due_on ?? ''}
                        onChange={e => change({ due_on: e.target.value || null })}
                    />
                </div>
                <div className="space-y-2">
                    <Label htmlFor={notesId}>{t('items.notes')}</Label>
                    <Textarea
                        id={notesId}
                        rows={5}
                        value={values.notes}
                        onChange={e => change({ notes: e.target.value })}
                    />
                </div>
                <DialogFooter>
                    <Button type="button" variant="outline" onClick={onClose}>
                        {t('common.cancel')}
                    </Button>
                    <Button type="submit" disabled={save.isPending}>
                        {t(save.isPending ? 'common.saving' : 'common.save')}
                    </Button>
                </DialogFooter>
            </form>
        </DialogContent>
    );
}
