export function closest(typed: string, known: string[]): string | undefined {
    const cell = (cells: number[], at: number): number =>
        cells[at] ?? Infinity;
    function distance(a: string, b: string): number {
        let row = [...Array(b.length + 1).keys()];
        for (let i = 1; i <= a.length; i++) {
            const next = [i];
            for (let j = 1; j <= b.length; j++) {
                next[j] = Math.min(
                    cell(row, j) + 1, cell(next, j - 1) + 1,
                    cell(row, j - 1) + (a[i - 1] === b[j - 1] ? 0 : 1)
                );
            }
            row = next;
        }
        return cell(row, b.length);
    }
    const [best] = known
        .map(name => ({ name, far: distance(typed.toLowerCase(), name) }))
        .filter(({ name, far }) => far <= Math.max(1, name.length / 3))
        .sort((a, b) => a.far - b.far);
    return best?.name;
}
