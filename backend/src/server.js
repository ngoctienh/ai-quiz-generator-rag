import { createApp } from './app.js';
import { config } from './config.js';
import { pool } from './db.js';
import { ROLE, roleId } from './services/roles.js';
import { runMigrations } from './models/migrations.js';

// Kiểm tra sớm: CSDL truy cập được và đã seed vai trò
try {
  await pool.query('SELECT 1');
  await Promise.all(Object.values(ROLE).map(roleId));
  await runMigrations(); // tự thêm cột nguoi_dung.dia_chi nếu CSDL chưa có
} catch (err) {
  console.error(`Không khởi động được: ${err.message}`);
  process.exit(1);
}

const server = createApp().listen(config.port, () => {
  console.log(`EduSmart admin API đang chạy tại http://localhost:${config.port}`);
});

const shutdown = () => {
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
