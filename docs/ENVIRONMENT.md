# Settings on the server (`deploy/.env`)

Everything secret is here, never in the program or the browser. After a change: `docker compose up -d`. Any name can also be given as `NAME_FILE` for a Docker secret: DATABASE_URL, DATABASE_OWNER_URL, APP_KEY, BACKUP_KEY, SMTP_URL, SMS_HTTP_HEADERS, WHATSAPP_TOKEN, BACKUP_S3_KEY_ID, BACKUP_S3_SECRET.

| Name | Meaning |
|---|---|
| DOMAIN | Website address without https:// |
| POSTGRES_PASSWORD, OWNER_PASSWORD, APP_PASSWORD | Database users, made by `make-env.sh` |
| APP_KEY | Locks the authenticator secrets in the database |
| BACKUP_KEY | Locks the backup files. Never store it beside the backups |
| ADMIN_IP_ALLOW | Optional: only these internet addresses can open the Super Admin portal |
| PASSWORD_BREACH_CHECK | `0` stops the check of new passwords against the known-leaks list (only the first 5 characters of a hash are sent) |

## SMS codes (needed for owners to register by themselves)

In India every business text message must use a sender and wording registered on a telecom company's DLT platform.

1. Choose an SMS company with a web API and register the clinic as an entity on DLT.
2. Register a sender name and these messages as templates. Replace the changing parts with variables:
   - `{code} is your Puzhathi Veterinary Clinic code. Valid for 10 minutes. Do not share it.`
   - The booking messages in `src/notify.js` that you want to send (Malayalam is sent to owners who chose Malayalam).
3. Fill in, following your provider's API page. Example shape:

```
SMS_MODE=http
SMS_HTTP_URL=https://api.your-provider.example/send
SMS_HTTP_HEADERS={"authkey":"YOUR-KEY"}
SMS_HTTP_BODY={"to":"91{mobile}","message":"{text}","otp":"{code}"}
```

`{mobile}` is 10 digits. The body must be JSON.
4. Super Admin → Notifications → **Send test**, then switch SMS on.

**Without SMS:** Super Admin → System → "By staff". Owners register, then staff check the number by calling it.

## Email

`SMTP_URL=smtps://user:password@mail.example.org:465` and `MAIL_FROM=Puzhathi Veterinary Clinic <op@example.org>`. Used for staff activation links and notices.

## WhatsApp Business

Needs a Meta WhatsApp Business account and an approved template with **one** text variable, in Malayalam (`ml`) and English (`en`).
`WHATSAPP_URL=https://graph.facebook.com/VERSION/PHONE-NUMBER-ID/messages`, `WHATSAPP_TOKEN=…`, `WHATSAPP_TEMPLATE=name`.

## Off-site backup

Any S3 storage: `BACKUP_S3_ENDPOINT`, `BACKUP_S3_BUCKET`, `BACKUP_S3_REGION`, `BACKUP_S3_KEY_ID`, `BACKUP_S3_SECRET`. Give the key permission to **write only**, and switch on versioning or object lock in the storage account, so that someone who breaks into the server cannot erase old copies. The system does not delete old off-site files: set a lifecycle rule there.
Or a second disk: `BACKUP_OFFSITE_DIR=/offsite` and the volume line in `docker-compose.yml`.
