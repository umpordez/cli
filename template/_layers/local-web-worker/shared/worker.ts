export interface RunResult {
    overdue: number;
}

export interface Run {
    id: string;
    utc_started_on: string;
    utc_ended_on: string;
    result: RunResult | null;
    error: string;
}

export interface WorkerState {
    up: boolean;
    problem: string;
    running: boolean;
    next: string | null;
    run: Run | null;
}
