-- IMP-86 (D-67, RNF-13): the application connects as identity_app, which owns no table. It can read and change the
-- tables it works with, but only insert and read admin_actions, and it cannot disable the append-only triggers
-- (only the owner, the migration role identity, or a superuser can; limit L3).
-- The role is created outside Flyway (infra/postgres/main/01-create-service-databases.sh or
-- scripts/dev/create-identity-app-role.ps1). Without it (tests with Testcontainers) this migration does nothing.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'identity_app') THEN
        GRANT USAGE ON SCHEMA public TO identity_app;
        GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO identity_app;
        GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO identity_app;
        REVOKE UPDATE, DELETE, TRUNCATE ON admin_actions FROM identity_app;
        REVOKE ALL ON flyway_schema_history FROM identity_app;
        -- Tables and sequences of later migrations (created by identity) get the same rights
        ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO identity_app;
        ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO identity_app;
    END IF;
END
$$;
