# Database

PostgreSQL 16. 32 tables, made by `migrations/`. This page lists the real database after installation.

- `pzv_owner` owns the tables and is used only for updates, backup and restore. `pzv_app` runs the website; it cannot alter tables, or change or delete audit and history rows.
- All times are stored in UTC and shown in Indian time.
- **Double booking is impossible in the database itself:** a unique index allows one active booking per slot and seat number.
- Booking states: SUBMITTED, UNDER_REVIEW, SAVED, FORWARDED, CONFIRMED, COMPLETED, CANCELLED, REJECTED.

```mermaid
erDiagram
  public_users ||--o{ animals : owns
  public_users ||--o{ op_appointments : books
  animals ||--o{ op_appointments : for
  appointment_slots ||--o{ op_appointments : at
  op_appointments ||--o{ appointment_status_history : has
  op_appointments ||--o{ appointment_internal_remarks : has
  op_appointments ||--o{ appointment_forwarding_history : has
  staff_users ||--o{ op_appointments : handles
  roles ||--o{ staff_users : given
  roles ||--o{ role_permissions : has
  permissions ||--o{ role_permissions : in
  staff_users ||--o{ user_permissions : exceptions
  backup_records ||--o{ restoration_records : used
```

## animals

Animals named in bookings

| Column | Type | Notes |
|---|---|---|
| id | uuid | key |
| public_user_id | uuid | optional, → public_users |
| name | text |  |
| category | text |  |
| species | text |  |
| breed | text |  |
| sex | text |  |
| age_years | integer |  |
| age_months | integer |  |
| created_at | timestamp with time zone |  |

## appointment_drafts

Unfinished booking forms

| Column | Type | Notes |
|---|---|---|
| public_user_id | uuid | key, → public_users |
| data | jsonb |  |
| updated_at | timestamp with time zone |  |

## appointment_forwarding_history

Forwarding. Add only

| Column | Type | Notes |
|---|---|---|
| id | uuid | key |
| appointment_id | uuid | → op_appointments |
| at | timestamp with time zone |  |
| from_staff | uuid | → staff_users |
| to_staff | uuid | optional, → staff_users |
| to_department | text |  |
| priority | text |  |
| remarks | text |  |

## appointment_internal_remarks

Staff remarks. Add only, never sent to owners

| Column | Type | Notes |
|---|---|---|
| id | uuid | key |
| appointment_id | uuid | → op_appointments |
| at | timestamp with time zone |  |
| staff_id | uuid | → staff_users |
| officer_name | text |  |
| officer_code | text |  |
| related_action | text |  |
| remarks | text |  |

## appointment_slots

Date and time slots

| Column | Type | Notes |
|---|---|---|
| id | uuid | key |
| day | date |  |
| start_at | time without time zone |  |
| capacity | integer |  |

## appointment_status_history

Every step of a booking. Add only

| Column | Type | Notes |
|---|---|---|
| id | uuid | key |
| appointment_id | uuid | → op_appointments |
| at | timestamp with time zone |  |
| action | text |  |
| from_status | text | optional |
| to_status | text |  |
| actor_type | text |  |
| actor_id | uuid | optional |
| actor_name | text |  |
| actor_code | text |  |
| detail | jsonb |  |

## audit_logs

Sealed audit log. Add only; each row holds the hash of the one before

| Column | Type | Notes |
|---|---|---|
| id | bigint | key |
| at | timestamp with time zone |  |
| user_id | text |  |
| user_name | text |  |
| user_role | text |  |
| action | text |  |
| record | text |  |
| result | text |  |
| detail | text |  |
| ip | text |  |
| prev_hash | text |  |
| hash | text |  |

## backup_records

Backups

| Column | Type | Notes |
|---|---|---|
| id | uuid | key |
| kind | text |  |
| file_name | text |  |
| size_bytes | bigint |  |
| sha256 | text |  |
| schema_version | text |  |
| row_counts | jsonb |  |
| status | text |  |
| offsite | text |  |
| integrity | text |  |
| verified_at | timestamp with time zone | optional |
| error | text |  |
| started_at | timestamp with time zone |  |
| finished_at | timestamp with time zone | optional |
| created_by | text |  |

## clinical_documents

Treatment records: patients, visits, appointments, settings

| Column | Type | Notes |
|---|---|---|
| collection | text | key |
| id | text | key |
| data | jsonb |  |
| updated_at | timestamp with time zone |  |

## clinical_files

Animal photos and reports

| Column | Type | Notes |
|---|---|---|
| id | uuid | key |
| name | text |  |
| type | text |  |
| content | bytea |  |
| created_by | uuid | → staff_users |
| created_at | timestamp with time zone |  |

## deployments

Installed versions

| Column | Type | Notes |
|---|---|---|
| id | bigint | key |
| at | timestamp with time zone |  |
| version | text |  |

## holidays

Holidays and closed dates

| Column | Type | Notes |
|---|---|---|
| day | date | key |
| kind | text |  |
| reason_en | text |  |
| reason_ml | text |  |
| created_by | text |  |
| created_at | timestamp with time zone |  |

## hospital_settings

Clinic details and booking rules

| Column | Type | Notes |
|---|---|---|
| key | text | key |
| value | jsonb |  |
| updated_at | timestamp with time zone |  |
| updated_by | text |  |

## login_security_events

Login attempts

| Column | Type | Notes |
|---|---|---|
| id | bigint | key |
| at | timestamp with time zone |  |
| realm | text |  |
| event | text |  |
| subject | text |  |
| user_id | uuid | optional |
| ip | text |  |
| agent | text |  |

## notifications

Messages to send and sent

| Column | Type | Notes |
|---|---|---|
| id | uuid | key |
| recipient_type | text |  |
| recipient_id | uuid |  |
| kind | text |  |
| data | jsonb |  |
| channel | text |  |
| status | text |  |
| attempts | integer |  |
| last_error | text |  |
| created_at | timestamp with time zone |  |
| sent_at | timestamp with time zone | optional |
| read_at | timestamp with time zone | optional |

## one_time_codes

SMS, reset and activation codes (only a hash)

| Column | Type | Notes |
|---|---|---|
| id | uuid | key |
| purpose | text |  |
| subject | text |  |
| code_hash | text |  |
| data | jsonb |  |
| attempts | integer |  |
| created_at | timestamp with time zone |  |
| expires_at | timestamp with time zone |  |
| used_at | timestamp with time zone | optional |

## op_appointments

OP bookings

| Column | Type | Notes |
|---|---|---|
| id | uuid | key |
| reference | text |  |
| public_user_id | uuid | optional, → public_users |
| source | text |  |
| applicant_name | text |  |
| mobile | text |  |
| alt_mobile | text |  |
| address | text |  |
| locality | text |  |
| animal_id | uuid | → animals |
| animal_count | integer |  |
| reason | text |  |
| remarks | text |  |
| appointment_type | text |  |
| slot_id | uuid | → appointment_slots |
| seat_no | integer |  |
| day | date |  |
| start_at | time without time zone |  |
| status | text |  |
| priority | text |  |
| assigned_to | uuid | optional, → staff_users |
| assigned_department | text |  |
| public_reason | text |  |
| confirmed_by | uuid | optional, → staff_users |
| confirmed_at | timestamp with time zone | optional |
| clinical_op_no | text |  |
| consent_at | timestamp with time zone |  |
| version | integer |  |
| submitted_at | timestamp with time zone |  |
| updated_at | timestamp with time zone |  |

## permissions

The 18 permissions

| Column | Type | Notes |
|---|---|---|
| id | text | key |
| name_en | text |  |
| name_ml | text |  |
| sort | integer |  |

## public_users

Animal owners

| Column | Type | Notes |
|---|---|---|
| id | uuid | key |
| full_name | text |  |
| mobile | text |  |
| mobile_verified_at | timestamp with time zone | optional |
| mobile_verified_by | text |  |
| email | text |  |
| username | text |  |
| password_hash | text |  |
| password_changed_at | timestamp with time zone |  |
| address | text |  |
| locality | text |  |
| language | text |  |
| status | text |  |
| consent_version | text |  |
| consent_at | timestamp with time zone |  |
| created_at | timestamp with time zone |  |
| updated_at | timestamp with time zone |  |
| last_login_at | timestamp with time zone | optional |

## reference_counters

Running numbers, never reset by a restore

| Column | Type | Notes |
|---|---|---|
| name | text | key |
| n | bigint |  |

## restoration_records

Restorations

| Column | Type | Notes |
|---|---|---|
| id | uuid | key |
| backup_id | uuid | optional, → backup_records |
| mode | text |  |
| target | text |  |
| status | text |  |
| pre_backup_id | uuid | optional, → backup_records |
| checks | jsonb |  |
| error | text |  |
| started_at | timestamp with time zone |  |
| finished_at | timestamp with time zone | optional |
| created_by | text |  |

## role_permissions

Permissions of each role

| Column | Type | Notes |
|---|---|---|
| role_id | text | key, → roles |
| permission_id | text | key, → permissions |

## roles

Roles

| Column | Type | Notes |
|---|---|---|
| id | text | key |
| name_en | text |  |
| name_ml | text |  |
| is_system | boolean |  |
| created_at | timestamp with time zone |  |

## schema_migrations

Database updates already applied

| Column | Type | Notes |
|---|---|---|
| id | text | key |
| at | timestamp with time zone |  |

## sessions

Open logins (only a hash of the token)

| Column | Type | Notes |
|---|---|---|
| token_hash | text | key |
| realm | text |  |
| user_id | uuid |  |
| mfa | boolean |  |
| created_at | timestamp with time zone |  |
| last_seen | timestamp with time zone |  |
| expires_at | timestamp with time zone |  |
| reauth_at | timestamp with time zone | optional |
| ip | text |  |
| agent | text |  |

## special_sessions

Special OP days

| Column | Type | Notes |
|---|---|---|
| day | date | key |
| open_time | time without time zone |  |
| close_time | time without time zone |  |
| max_per_day | integer |  |
| note_en | text |  |
| note_ml | text |  |
| created_by | text |  |

## staff_recovery_codes

Recovery codes (only a hash)

| Column | Type | Notes |
|---|---|---|
| id | uuid | key |
| staff_id | uuid | → staff_users |
| code_hash | text |  |
| used_at | timestamp with time zone | optional |

## staff_users

Doctor, staff and Super Administrators

| Column | Type | Notes |
|---|---|---|
| id | uuid | key |
| staff_code | text |  |
| full_name | text |  |
| employee_id | text |  |
| designation | text |  |
| department | text |  |
| username | text |  |
| mobile | text |  |
| email | text |  |
| registration_no | text |  |
| role_id | text | → roles |
| status | text |  |
| mfa_required | boolean |  |
| password_hash | text | optional |
| password_changed_at | timestamp with time zone | optional |
| totp_secret | text | optional |
| totp_last_step | bigint |  |
| mfa_enabled | boolean |  |
| expires_on | date | optional |
| created_by | uuid | optional, → staff_users |
| created_at | timestamp with time zone |  |
| updated_at | timestamp with time zone |  |
| last_login_at | timestamp with time zone | optional |

## system_configurations

Accounts, notifications, backup, retention

| Column | Type | Notes |
|---|---|---|
| key | text | key |
| value | jsonb |  |
| updated_at | timestamp with time zone |  |
| updated_by | text |  |

## system_errors

Errors for the health page

| Column | Type | Notes |
|---|---|---|
| id | bigint | key |
| at | timestamp with time zone |  |
| area | text |  |
| message | text |  |

## trusted_devices

Remembered staff devices

| Column | Type | Notes |
|---|---|---|
| token_hash | text | key |
| staff_id | uuid | → staff_users |
| created_at | timestamp with time zone |  |
| expires_at | timestamp with time zone |  |
| agent | text |  |

## user_permissions

Exceptions for one person

| Column | Type | Notes |
|---|---|---|
| staff_id | uuid | key, → staff_users |
| permission_id | text | key, → permissions |
| granted | boolean |  |
