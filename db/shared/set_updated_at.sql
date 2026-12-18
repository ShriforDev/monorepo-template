-- Shared function: set_updated_at
-- Keeps the standard updated_at column correct on every update.
-- Spec: docs/baseline/04-database/schema-conventions.md#every-table
--
-- Defined once here and created in every service's own schema. Never schema-qualified.
-- Attach to each business table:
--   CREATE TRIGGER trg_<table>_updated_at BEFORE UPDATE ON <table>
--       FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$;
