-- Shared system table: dead_letter_events
-- Events that failed after all retries (or failed validation), kept for review and replay.
-- Spec: docs/baseline/02-api/events.md#dead_letter_events
--
-- Defined once here and created in every service's own schema. Never schema-qualified.

CREATE TABLE dead_letter_events (
    consumer      text        NOT NULL,  -- handler that failed
    event_id      uuid        NOT NULL,
    event_type    text        NOT NULL,
    partition_key text        NOT NULL,  -- affected entity's public ID
    headers       jsonb       NOT NULL,  -- original envelope, for an exact replay
    payload       bytea       NOT NULL,  -- original Protobuf body
    error         text        NOT NULL,  -- last error
    attempts      int         NOT NULL,
    status        text        NOT NULL,  -- 'dead' | 'replayed' | 'discarded'
    failed_at     timestamptz NOT NULL DEFAULT now(),
    resolved_at   timestamptz,
    resolved_by   text,

    CONSTRAINT pk_dead_letter_events PRIMARY KEY (consumer, event_id),
    CONSTRAINT chk_dead_letter_events_status CHECK (status IN ('dead', 'replayed', 'discarded'))
);

CREATE INDEX idx_dead_letter_events_dead ON dead_letter_events (failed_at) WHERE status = 'dead';
