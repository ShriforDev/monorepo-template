-- Shared system table: outbox_events
-- Events saved in the same transaction as the business change, then published by the relay.
-- Spec: docs/baseline/02-api/events.md#outbox-sender
--
-- Defined once here and created in every service's own schema. Never schema-qualified.

CREATE TABLE outbox_events (
    seq           bigint      GENERATED ALWAYS AS IDENTITY,  -- send order, assigned at insert
    event_id      uuid        NOT NULL,  -- event identity (UUID v7); consumers deduplicate on it
    event_type    text        NOT NULL,  -- e.g. 'invoices.v1.InvoicePaid'
    partition_key text        NOT NULL,  -- entity public ID; keeps one entity's events in order
    payload       bytea       NOT NULL,  -- encoded Protobuf message
    traceparent   text,
    occurred_at   timestamptz NOT NULL DEFAULT now(),  -- the transaction's now()
    published_at  timestamptz,           -- NULL until published
    attempts      int         NOT NULL DEFAULT 0,
    last_error    text,

    CONSTRAINT pk_outbox_events PRIMARY KEY (seq),
    CONSTRAINT uq_outbox_events_event_id UNIQUE (event_id)
);

CREATE INDEX idx_outbox_events_pending ON outbox_events (seq) WHERE published_at IS NULL;
CREATE INDEX idx_outbox_events_published_at ON outbox_events (published_at);
