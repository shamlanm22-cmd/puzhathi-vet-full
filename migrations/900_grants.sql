-- Rights of the web application's own database role. Run again after every migration.
-- It can add audit and history rows but never change or delete them, and cannot alter tables.
GRANT USAGE ON SCHEMA public TO :"app";
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO :"app";
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO :"app";
REVOKE UPDATE, DELETE ON audit_logs, appointment_status_history, appointment_internal_remarks, appointment_forwarding_history FROM :"app";
REVOKE DELETE ON op_appointments, staff_users, public_users, backup_records, restoration_records, reference_counters FROM :"app";
REVOKE INSERT, UPDATE, DELETE ON permissions, schema_migrations FROM :"app";
