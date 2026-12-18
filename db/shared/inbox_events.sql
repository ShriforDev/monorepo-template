-- Shared system table: inbox_events
-- Events a consumer has already handled; makes redelivered events harmless.
-- Spec: docs/baseline/02-api/events.md#inbox-receiver
--
-- Defined once here and created in every service's own schema. Never schema-qualified.

CREATE TABLE inbox_events (
    consumer     text        NOT NULL,  -- '<service>.<handler>', e.g. 'billing.send-receipt'
    event_id     uuid        NOT NULL,
    event_type   text        NOT NULL,
    processed_at timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT pk_inbox_events PRIMARY KEY (consumer, event_id)
);

CREATE INDEX idx_inbox_events_processed_at ON inbox_events (processed_at);
