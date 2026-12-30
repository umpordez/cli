export function count(n: number, one: string, many = `${one}s`): string {
    return `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
}

export function ago(date: string | Date, now = Date.now()): string {
    const minutes = Math.floor((now - new Date(date).getTime()) / 60_000);
    if (minutes < 1) {
        return 'just now';
    }
    if (minutes < 60) {
        return `${count(minutes, 'minute')} ago`;
    }
    return minutes < 60 * 24
        ? `${count(Math.floor(minutes / 60), 'hour')} ago`
        : `${count(Math.floor(minutes / 60 / 24), 'day')} ago`;
}
