const cellAt = (cells: number[], at: number): number => cells[at] ?? Infinity;

function distance(a: string, b: string): number {
    let row = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) {
        const next = [i];
        for (let j = 1; j <= b.length; j++) {
            next[j] = Math.min(
                cellAt(row, j) + 1, cellAt(next, j - 1) + 1,
                cellAt(row, j - 1) + (a[i - 1] === b[j - 1] ? 0 : 1)
            );
        }
        row = next;
    }
    return cellAt(row, b.length);
}

export function closest(typed: string, known: string[]): string | undefined {
    const [best] = known
        .map(name => ({ name, far: distance(typed.toLowerCase(), name) }))
        .filter(({ name, far }) => far <= Math.max(1, name.length / 3))
        .sort((a, b) => a.far - b.far);
    return best?.name;
}
