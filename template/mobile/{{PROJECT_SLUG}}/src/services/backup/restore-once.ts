interface Steps {
    isDone: () => Promise<boolean>;
    restore: () => Promise<boolean>;
    markDone: () => Promise<void>;
}

let running: Promise<boolean> | null = null;

async function run({ isDone, restore, markDone }: Steps): Promise<boolean> {
    if (await isDone()) {
        return false;
    }
    const restored = await restore();
    await markDone();
    return restored;
}

export function restoreOnce(steps: Steps): Promise<boolean> {
    running ??= run(steps).finally(() => {
        running = null;
    });
    return running;
}
