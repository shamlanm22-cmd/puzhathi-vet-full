-- Puzhathi Veterinary Clinic: OP appointment and administration system
-- Run by the owner role. The web application uses a second role with fewer rights (see the end).

CREATE TABLE roles (
  id            text PRIMARY KEY CHECK (id ~ '^[a-z0-9_]{2,40}$'),
  name_en       text NOT NULL,
  name_ml       text NOT NULL DEFAULT '',
  is_system     boolean NOT NULL DEFAULT false,      -- the Super Administrator role
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE permissions (
  id            text PRIMARY KEY,
  name_en       text NOT NULL,
  name_ml       text NOT NULL,
  sort          int  NOT NULL
);
CREATE TABLE role_permissions (
  role_id       text NOT NULL REFERENCES roles ON DELETE CASCADE,
  permission_id text NOT NULL REFERENCES permissions,
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE staff_users (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_code      text NOT NULL UNIQUE,               -- generated: PZV-S-0001
  full_name       text NOT NULL,
  employee_id     text NOT NULL DEFAULT '',           -- PEN, if applicable
  designation     text NOT NULL DEFAULT '',
  department      text NOT NULL DEFAULT '',
  username        text NOT NULL,
  mobile          text NOT NULL DEFAULT '',
  email           text NOT NULL DEFAULT '',
  registration_no text NOT NULL DEFAULT '',           -- veterinary council registration
  role_id         text NOT NULL REFERENCES roles,
  status          text NOT NULL DEFAULT 'invited' CHECK (status IN ('invited','active','inactive','suspended','locked')),
  mfa_required    boolean NOT NULL DEFAULT true,
  password_hash   text,
  password_changed_at timestamptz,
  totp_secret     text,                               -- encrypted with APP_KEY
  totp_last_step  bigint NOT NULL DEFAULT 0,
  mfa_enabled     boolean NOT NULL DEFAULT false,
  expires_on      date,
  created_by      uuid REFERENCES staff_users,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  last_login_at   timestamptz
);
CREATE UNIQUE INDEX staff_username_uq ON staff_users (lower(username));
CREATE TABLE user_permissions (                       -- individual additions and removals
  staff_id      uuid NOT NULL REFERENCES staff_users ON DELETE CASCADE,
  permission_id text NOT NULL REFERENCES permissions,
  granted       boolean NOT NULL,
  PRIMARY KEY (staff_id, permission_id)
);
CREATE TABLE staff_recovery_codes (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id  uuid NOT NULL REFERENCES staff_users ON DELETE CASCADE,
  code_hash text NOT NULL,
  used_at   timestamptz
);

CREATE TABLE public_users (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name       text NOT NULL,
  mobile          text NOT NULL CHECK (mobile ~ '^[6-9][0-9]{9}$'),
  mobile_verified_at timestamptz,
  mobile_verified_by text NOT NULL DEFAULT '',        -- 'otp' or the staff code
  email           text NOT NULL DEFAULT '',
  username        text NOT NULL,
  password_hash   text NOT NULL,
  password_changed_at timestamptz NOT NULL DEFAULT now(),
  address         text NOT NULL,
  locality        text NOT NULL,
  language        text NOT NULL DEFAULT 'ml' CHECK (language IN ('ml','en')),
  status          text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','deleted')),
  consent_version text NOT NULL,
  consent_at      timestamptz NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  last_login_at   timestamptz
);
CREATE UNIQUE INDEX public_username_uq ON public_users (lower(username));
-- one verified account per mobile number; an unverified one cannot block the real owner
CREATE UNIQUE INDEX public_mobile_uq ON public_users (mobile) WHERE mobile_verified_at IS NOT NULL AND status <> 'deleted';

CREATE TABLE sessions (
  token_hash  text PRIMARY KEY,                       -- the token itself is only in the browser cookie
  realm       text NOT NULL CHECK (realm IN ('public','official','admin')),
  user_id     uuid NOT NULL,
  mfa         boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now(),
  last_seen   timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz NOT NULL,
  reauth_at   timestamptz,
  ip          text NOT NULL DEFAULT '',
  agent       text NOT NULL DEFAULT ''
);
CREATE INDEX sessions_user ON sessions (user_id);
CREATE TABLE trusted_devices (
  token_hash text PRIMARY KEY, staff_id uuid NOT NULL REFERENCES staff_users ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL, agent text NOT NULL DEFAULT ''
);
CREATE TABLE one_time_codes (                         -- OTPs, activation links and reset codes; only hashes are kept
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purpose    text NOT NULL,
  subject    text NOT NULL,
  code_hash  text NOT NULL,
  data       jsonb NOT NULL DEFAULT '{}',
  attempts   int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  used_at    timestamptz
);
CREATE INDEX otc_subject ON one_time_codes (purpose, subject);
CREATE TABLE login_security_events (
  id          bigserial PRIMARY KEY,
  at          timestamptz NOT NULL DEFAULT now(),
  realm       text NOT NULL,
  event       text NOT NULL,                          -- success, failure, locked, logout, otp_sent, suspicious ...
  subject     text NOT NULL,                          -- keyed hash of what was typed, so names are not collected
  user_id     uuid,
  ip          text NOT NULL DEFAULT '',
  agent       text NOT NULL DEFAULT ''
);
CREATE INDEX lse_subject ON login_security_events (realm, subject, at);
CREATE INDEX lse_ip ON login_security_events (ip, at);
CREATE INDEX lse_user ON login_security_events (user_id, at);

CREATE TABLE hospital_settings (key text PRIMARY KEY, value jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(), updated_by text NOT NULL DEFAULT '');
CREATE TABLE system_configurations (key text PRIMARY KEY, value jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(), updated_by text NOT NULL DEFAULT '');
CREATE TABLE holidays (day date PRIMARY KEY, kind text NOT NULL DEFAULT 'holiday' CHECK (kind IN ('holiday','disabled')), reason_en text NOT NULL DEFAULT '', reason_ml text NOT NULL DEFAULT '', created_by text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE special_sessions (day date PRIMARY KEY, open_time time NOT NULL, close_time time NOT NULL, max_per_day int NOT NULL CHECK (max_per_day > 0), note_en text NOT NULL DEFAULT '', note_ml text NOT NULL DEFAULT '', created_by text NOT NULL DEFAULT '', CHECK (close_time > open_time));

CREATE TABLE reference_counters (name text PRIMARY KEY, n bigint NOT NULL);

CREATE TABLE appointment_slots (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  day       date NOT NULL,
  start_at  time NOT NULL,
  capacity  int NOT NULL CHECK (capacity > 0),
  UNIQUE (day, start_at)
);
CREATE TABLE animals (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_user_id uuid REFERENCES public_users,
  name        text NOT NULL,
  category    text NOT NULL CHECK (category IN ('dog','cat','cow','goat','sheep','calf','buffalo','other')),
  species     text NOT NULL DEFAULT '',
  breed       text NOT NULL DEFAULT '',
  sex         text NOT NULL CHECK (sex IN ('male','female','unknown')),
  age_years   int NOT NULL CHECK (age_years BETWEEN 0 AND 80),
  age_months  int NOT NULL CHECK (age_months BETWEEN 0 AND 11),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX animals_user ON animals (public_user_id);

CREATE TABLE op_appointments (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference     text NOT NULL UNIQUE,                 -- PZV-OP-2026-00001
  public_user_id uuid REFERENCES public_users,        -- empty when staff booked for a visitor or caller
  source        text NOT NULL CHECK (source IN ('public','staff')),
  applicant_name text NOT NULL,
  mobile        text NOT NULL,
  alt_mobile    text NOT NULL DEFAULT '',
  address       text NOT NULL,
  locality      text NOT NULL,
  animal_id     uuid NOT NULL REFERENCES animals,
  animal_count  int NOT NULL CHECK (animal_count BETWEEN 1 AND 500),
  reason        text NOT NULL,
  remarks       text NOT NULL DEFAULT '',             -- written by the applicant
  appointment_type text NOT NULL CHECK (appointment_type IN ('consultation','vaccination','follow_up','deworming','wound','other')),
  slot_id       uuid NOT NULL REFERENCES appointment_slots,
  seat_no       int NOT NULL CHECK (seat_no > 0),
  day           date NOT NULL,
  start_at      time NOT NULL,
  status        text NOT NULL DEFAULT 'SUBMITTED' CHECK (status IN ('SUBMITTED','UNDER_REVIEW','SAVED','CONFIRMED','FORWARDED','COMPLETED','CANCELLED','REJECTED')),
  priority      text NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal','high','urgent')),
  assigned_to   uuid REFERENCES staff_users,
  assigned_department text NOT NULL DEFAULT '',
  public_reason text NOT NULL DEFAULT '',             -- reason shown to the applicant on rejection or cancellation
  confirmed_by  uuid REFERENCES staff_users,
  confirmed_at  timestamptz,
  clinical_op_no text NOT NULL DEFAULT '',            -- OP ticket made in the treatment records system
  consent_at    timestamptz NOT NULL,
  version       int NOT NULL DEFAULT 1,
  submitted_at  timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
-- The database itself refuses two active bookings in the same place of the same slot
CREATE UNIQUE INDEX appointment_seat_uq ON op_appointments (slot_id, seat_no) WHERE status NOT IN ('CANCELLED','REJECTED');
CREATE INDEX op_day ON op_appointments (day, start_at);
CREATE INDEX op_status ON op_appointments (status);
CREATE INDEX op_user ON op_appointments (public_user_id);
CREATE INDEX op_assigned ON op_appointments (assigned_to);
CREATE INDEX op_mobile ON op_appointments (mobile);
CREATE TABLE appointment_drafts (public_user_id uuid PRIMARY KEY REFERENCES public_users ON DELETE CASCADE, data jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now());

CREATE TABLE appointment_status_history (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id uuid NOT NULL REFERENCES op_appointments,
  at             timestamptz NOT NULL DEFAULT clock_timestamp(),
  action         text NOT NULL,
  from_status    text,
  to_status      text NOT NULL,
  actor_type     text NOT NULL CHECK (actor_type IN ('public','staff','system')),
  actor_id       uuid,
  actor_name     text NOT NULL,
  actor_code     text NOT NULL DEFAULT '',
  detail         jsonb NOT NULL DEFAULT '{}'
);
CREATE INDEX ash_appt ON appointment_status_history (appointment_id, at);
CREATE TABLE appointment_internal_remarks (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id uuid NOT NULL REFERENCES op_appointments,
  at             timestamptz NOT NULL DEFAULT clock_timestamp(),
  staff_id       uuid NOT NULL REFERENCES staff_users,
  officer_name   text NOT NULL,
  officer_code   text NOT NULL,
  related_action text NOT NULL,
  remarks        text NOT NULL
);
CREATE INDEX air_appt ON appointment_internal_remarks (appointment_id, at);
CREATE TABLE appointment_forwarding_history (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id uuid NOT NULL REFERENCES op_appointments,
  at             timestamptz NOT NULL DEFAULT clock_timestamp(),
  from_staff     uuid NOT NULL REFERENCES staff_users,
  to_staff       uuid REFERENCES staff_users,
  to_department  text NOT NULL DEFAULT '',
  priority       text NOT NULL,
  remarks        text NOT NULL,
  CHECK (to_staff IS NOT NULL OR to_department <> '')
);
CREATE INDEX afh_appt ON appointment_forwarding_history (appointment_id, at);

CREATE TABLE notifications (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_type text NOT NULL CHECK (recipient_type IN ('public','staff')),
  recipient_id uuid NOT NULL,
  kind        text NOT NULL,
  data        jsonb NOT NULL DEFAULT '{}',            -- reference number, date and status only
  channel     text NOT NULL CHECK (channel IN ('website','email','sms','whatsapp')),
  status      text NOT NULL CHECK (status IN ('queued','sent','failed','skipped')),
  attempts    int NOT NULL DEFAULT 0,
  last_error  text NOT NULL DEFAULT '',
  created_at  timestamptz NOT NULL DEFAULT now(),
  sent_at     timestamptz,
  read_at     timestamptz
);
CREATE INDEX notif_rcpt ON notifications (recipient_type, recipient_id, created_at DESC);
CREATE INDEX notif_queue ON notifications (created_at) WHERE status = 'queued';

CREATE TABLE audit_logs (
  id        bigserial PRIMARY KEY,
  at        timestamptz NOT NULL,
  user_id   text NOT NULL,
  user_name text NOT NULL,
  user_role text NOT NULL,
  action    text NOT NULL,
  record    text NOT NULL DEFAULT '',
  result    text NOT NULL DEFAULT 'success',
  detail    text NOT NULL DEFAULT '',
  ip        text NOT NULL DEFAULT '',
  prev_hash text NOT NULL,
  hash      text NOT NULL                             -- each entry seals the one before it
);
CREATE INDEX audit_at ON audit_logs (at);
CREATE INDEX audit_user ON audit_logs (user_id, at);

CREATE TABLE backup_records (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind        text NOT NULL CHECK (kind IN ('daily','weekly','monthly','manual','pre_update','pre_restore')),
  file_name   text NOT NULL DEFAULT '',
  size_bytes  bigint NOT NULL DEFAULT 0,
  sha256      text NOT NULL DEFAULT '',
  schema_version text NOT NULL DEFAULT '',
  row_counts  jsonb NOT NULL DEFAULT '{}',
  status      text NOT NULL CHECK (status IN ('running','success','failed','expired')),
  offsite     text NOT NULL DEFAULT 'not_configured' CHECK (offsite IN ('not_configured','copied','failed')),
  integrity   text NOT NULL DEFAULT 'not_checked' CHECK (integrity IN ('not_checked','verified','failed')),
  verified_at timestamptz,
  error       text NOT NULL DEFAULT '',
  started_at  timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  created_by  text NOT NULL
);
CREATE TABLE restoration_records (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  backup_id   uuid REFERENCES backup_records,
  mode        text NOT NULL CHECK (mode IN ('test','full','disaster')),
  target      text NOT NULL,
  status      text NOT NULL CHECK (status IN ('running','success','failed')),
  pre_backup_id uuid REFERENCES backup_records,
  checks      jsonb NOT NULL DEFAULT '{}',
  error       text NOT NULL DEFAULT '',
  started_at  timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  created_by  text NOT NULL
);
CREATE TABLE system_errors (id bigserial PRIMARY KEY, at timestamptz NOT NULL DEFAULT now(), area text NOT NULL, message text NOT NULL);
CREATE TABLE deployments (id bigserial PRIMARY KEY, at timestamptz NOT NULL DEFAULT now(), version text NOT NULL);

-- Treatment records system (OP tickets, consultations, prescriptions), staff only
CREATE TABLE clinical_documents (
  collection text NOT NULL, id text NOT NULL, data jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (collection, id)
);
CREATE INDEX clinical_gin ON clinical_documents USING gin (data jsonb_path_ops);
CREATE INDEX clinical_date ON clinical_documents (collection, (data->>'date'));
CREATE TABLE clinical_files (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, type text NOT NULL, content bytea NOT NULL, created_by uuid NOT NULL REFERENCES staff_users, created_at timestamptz NOT NULL DEFAULT now());

-- History and audit rows can be added, never changed or removed
CREATE FUNCTION forbid_change() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION '% rows cannot be changed or deleted', TG_TABLE_NAME; END $$;
CREATE TRIGGER audit_locked   BEFORE UPDATE OR DELETE ON audit_logs FOR EACH ROW EXECUTE FUNCTION forbid_change();
CREATE TRIGGER audit_locked_t BEFORE TRUNCATE ON audit_logs FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();
CREATE TRIGGER ash_locked BEFORE UPDATE OR DELETE ON appointment_status_history FOR EACH ROW EXECUTE FUNCTION forbid_change();
CREATE TRIGGER air_locked BEFORE UPDATE OR DELETE ON appointment_internal_remarks FOR EACH ROW EXECUTE FUNCTION forbid_change();
CREATE TRIGGER afh_locked BEFORE UPDATE OR DELETE ON appointment_forwarding_history FOR EACH ROW EXECUTE FUNCTION forbid_change();
