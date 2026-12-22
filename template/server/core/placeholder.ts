const PLACEHOLDER = /change-?me|your-|example|placeholder|\{\{/i;

export function isPlaceholder(value: string | undefined): boolean {
    return !value || PLACEHOLDER.test(value);
}
