export function today(date: Date = new Date()): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

export function partsOf(day: string): [number, number, number] {
    const [y = NaN, m = NaN, d = NaN] = day.split('-').map(Number);
    return [y, m, d];
}

export function addDays(day: string, days: number): string {
    const [y, m, d] = partsOf(day);
    return today(new Date(y, m - 1, d + days));
}

export function formatClock(ms: number): string {
    const total = Math.max(0, Math.round(ms / 1000));
    const m = Math.floor(total / 60);
    const s = String(total % 60).padStart(2, '0');
    return `${m}:${s}`;
}
