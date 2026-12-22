// What the worker says, to the server and to the web app.

/** What one run of the task found: see server/worker/task.ts. */
export interface RunResult {
    /** Items past their due date that are not done. */
    overdue: number;
}

export interface Run {
    id: string;
    utc_started_on: string;
    utc_ended_on: string;
    /** null when it failed: `error` says why. */
    result: RunResult | null;
    error: string;
}

export interface WorkerState {
    /** The process answers. */
    up: boolean;
    /** Why it does not, when there is more to say than "off". */
    problem: string;
    /** A run is going on now. */
    running: boolean;
    /** When the next one starts by itself. */
    next: string | null;
    /** The last one that ended. */
    run: Run | null;
}
