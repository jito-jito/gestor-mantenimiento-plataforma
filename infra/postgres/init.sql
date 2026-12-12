-- Local PostgreSQL bootstrap (docker compose runs it once, on an empty volume).
-- One SQL user per service, as in section 3.2 of the architecture: each service creates and
-- owns only its own schema (assets, maintenance, notifications). No service can read another's schema.

CREATE USER asset_service WITH PASSWORD 'asset_service';
CREATE USER maintenance_service WITH PASSWORD 'maintenance_service';
CREATE USER notification_service WITH PASSWORD 'notification_service';

-- Lets each service create its own schema on first migration.
GRANT CREATE ON DATABASE gestor_mantenimiento TO asset_service, maintenance_service, notification_service;

-- Shared schema for the migration journals (one table per service, see MIGRATION_CONFIG).
CREATE SCHEMA drizzle;
GRANT USAGE, CREATE ON SCHEMA drizzle TO asset_service, maintenance_service, notification_service;
