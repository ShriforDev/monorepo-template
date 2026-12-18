-- Shared system table: idempotency_keys
-- Remembers handled requests so a retry returns the saved result instead of running again.
-- Spec: docs/baseline/04-database/schema-conventions.md#idempotency_keys
--
-- Defined once here and created in every service's own schema. Never schema-qualified.

CREATE TABLE idempotency_keys (
    scope         text        NOT NULL,  -- user's internal ID, calling service's name, or 'anonymous'
    key           uuid        NOT NULL,  -- the client's Idempotency-Key
    request_hash  text        NOT NULL,  -- hash of method + path + body
    status        text        NOT NULL,  -- 'processing' | 'done'
    response_code int,                   -- set when done
    response_body jsonb,                 -- NULL for 204 or while processing
    created_at    timestamptz NOT NULL DEFAULT now(),  -- start of the current attempt

    CONSTRAINT pk_idempotency_keys PRIMARY KEY (scope, key),
    CONSTRAINT chk_idempotency_keys_status CHECK (status IN ('processing', 'done'))
);

CREATE INDEX idx_idempotency_keys_created_at ON idempotency_keys (created_at);
