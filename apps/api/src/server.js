import { app } from './app.js';
import { env } from './config/env.js';
import { checkDatabase, pool } from './config/database.js';

try {
  await checkDatabase();
  console.log(`MySQL connected: ${env.DB_NAME}@${env.DB_HOST}:${env.DB_PORT}`);
} catch (error) {
  console.error(`MySQL connection failed (${env.DB_HOST}:${env.DB_PORT}/${env.DB_NAME}): ${error.message}`);
  process.exit(1);
}

const server = app.listen(env.PORT, () => console.log(`EduSmart API listening on http://localhost:${env.PORT}`));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(async () => { await pool.end(); process.exit(0); }));
