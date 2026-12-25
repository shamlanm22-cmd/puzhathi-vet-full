import { build } from './app.js';
import { cfg, production } from './config.js';
import { q, one, pool } from './db.js';
import { startJobs } from './jobs.js';
const app = await build(); await q('SELECT 1 FROM schema_migrations LIMIT 1');
if ((await one('SELECT version FROM deployments ORDER BY id DESC LIMIT 1'))?.version !== cfg.version) await q('INSERT INTO deployments (version) VALUES ($1)', [cfg.version]);
await startJobs(); await app.listen({ port: cfg.port, host: cfg.host }); console.log(`Puzhathi ${cfg.version} on port ${cfg.port} (${production ? 'production' : 'development'})`);
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, async () => { await app.close(); await pool.end(); process.exit(0); });
