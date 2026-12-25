// All settings that differ between servers come from environment variables. Secrets never go in the code.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const env = process.env;
const secret = n => env[n + '_FILE'] ? readFileSync(env[n + '_FILE'], 'utf8').trim() : (env[n] || '');
const key32 = (n, need = true) => {
  const v = secret(n); if (!v) { if (need) throw new Error(`${n} is missing. Create one with: openssl rand -base64 32`); return null; }
  const b = Buffer.from(v, 'base64'); if (b.length !== 32) throw new Error(`${n} must be 32 random bytes in base64 (openssl rand -base64 32).`); return b;
};
export const production = env.NODE_ENV === 'production';
export const cfg = {
  version: JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).version,
  port: +(env.PORT || 8080), host: env.HOST || '0.0.0.0',
  baseUrl: (env.BASE_URL || 'http://localhost:8080').replace(/\/$/, ''),
  db: secret('DATABASE_URL'), ownerDb: secret('DATABASE_OWNER_URL'),
  appKey: key32('APP_KEY'), backupKey: key32('BACKUP_KEY'),
  backupDir: env.BACKUP_DIR || './backups', offsiteDir: env.BACKUP_OFFSITE_DIR || '',
  s3: env.BACKUP_S3_ENDPOINT ? { endpoint: env.BACKUP_S3_ENDPOINT.replace(/\/$/, ''), bucket: env.BACKUP_S3_BUCKET, region: env.BACKUP_S3_REGION || 'auto', id: secret('BACKUP_S3_KEY_ID'), secret: secret('BACKUP_S3_SECRET') } : null,
  smtp: secret('SMTP_URL'), mailFrom: env.MAIL_FROM || '',
  sms: { mode: env.SMS_MODE || 'none', url: env.SMS_HTTP_URL || '', headers: secret('SMS_HTTP_HEADERS') || '{}', body: env.SMS_HTTP_BODY || '' },
  wa: { url: env.WHATSAPP_URL || '', token: secret('WHATSAPP_TOKEN'), template: env.WHATSAPP_TEMPLATE || '' },
  adminIps: (env.ADMIN_IP_ALLOW || '').split(',').map(s => s.trim()).filter(Boolean),
  trustProxy: env.TRUST_PROXY === '1', breachCheck: env.PASSWORD_BREACH_CHECK !== '0',
  jobs: env.RUN_JOBS !== '0', pgBin: env.PG_BIN ? env.PG_BIN.replace(/\/$/, '') + '/' : ''
};
export const https = cfg.baseUrl.startsWith('https://');
if (production) {
  if (!https) throw new Error('BASE_URL must start with https:// in production.');
  if (cfg.sms.mode === 'console') throw new Error('SMS_MODE=console is only for testing and is refused in production.');
  if (createHash('sha256').update(cfg.appKey).digest().equals(createHash('sha256').update(cfg.backupKey).digest())) throw new Error('APP_KEY and BACKUP_KEY must be different.');
}
export const smsReady = () => cfg.sms.mode === 'console' || (cfg.sms.mode === 'http' && !!cfg.sms.url);
export const mailReady = () => !!cfg.smtp && !!cfg.mailFrom;
export const waReady = () => !!(cfg.wa.url && cfg.wa.token && cfg.wa.template);
