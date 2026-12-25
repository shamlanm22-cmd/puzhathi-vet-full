# Backup and restoration manual

**Target:** lose at most 24 hours of work, and be running again within 8 hours. For less loss, make a manual backup after each OP session.

## What happens by itself

- Every day at 1:30 AM (IST) a full backup; also a weekly and a monthly one. Times and numbers to keep are on the Backup page.
- Each file is encrypted (AES-256-GCM), opened again and checked, then copied off-site if that is set up.
- If a backup fails, every Super Administrator gets an alert.
- Password hashes are inside the encrypted file; login sessions and one-time codes are not. Plain passwords do not exist anywhere.

A backup on the same server does not protect against losing the server. **Set up the off-site copy.** Keep `BACKUP_KEY` and `APP_KEY` in a different place from the files.

## Manual backup

Backups → Create manual backup → wait for **Success** and **Verified**. Always do this before an update.

## Test restoration (monthly)

Restoration → Test restoration → password and code. It rebuilds the backup in a separate temporary database, compares the number of rows in every table, then removes it. The live system does not change.

## Restoring the live system

Only when data was lost or damaged.

1. Tell staff to stop entering data.
2. Do a test restoration of the same file first.
3. Restore live system → type the file name, your password and code.
4. The system makes a safety backup of the present data, pauses the website, restores everything in one step (it either works fully or changes nothing), and opens again.
5. Everyone logs in again. Enter the work done after that backup from paper or from the safety backup.

The audit log, backup list and number counters are kept, so no booking number is used twice.

## When something goes wrong

| What | Do |
|---|---|
| One booking entered wrongly | Correct it on the screen. Do not restore |
| Many records deleted or wrong | Live restore, as above |
| Backup says **Damaged** | Use another one. Find out why (disk failing?) |
| Live restore fails | Nothing was changed. Read the error in the history |
| Hacked or keys leaked | Stop the server, keep it for investigation, install new with **new** keys, restore, reset all passwords |

## Everything is lost: a new server

You need the program, the saved `APP_KEY` and `BACKUP_KEY`, and from the off-site storage both files: `….pzvb` and `….pzvb.json`.

```bash
sh deploy/make-env.sh clinic.example.org
nano deploy/.env                     # replace APP_KEY and BACKUP_KEY with the saved ones
mkdir /root/r && cp puzhathi-*.pzvb* /root/r && chown -R 1000 /root/r
cd deploy && docker compose up -d --build db
docker compose run --rm -v /root/r:/r app node src/cli.js disaster-restore /r/FILE.pzvb
docker compose up -d
```

Do **not** run `migrate` first: the database must be empty. Log in and check the latest bookings. Practise this once a year on a trial server.
