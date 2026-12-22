CREATE TABLE worker_runs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    utc_started_on timestamptz NOT NULL,
    utc_ended_on timestamptz NOT NULL,
    result jsonb,
    error text NOT NULL DEFAULT '',
    utc_created_on timestamptz NOT NULL DEFAULT now(),
    utc_updated_on timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX worker_runs_started_idx ON worker_runs (utc_started_on DESC);
