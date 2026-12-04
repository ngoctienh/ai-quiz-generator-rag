import 'dotenv/config';

const env = process.env;
const num = (v, d) => (v === undefined || v === '' ? d : Number(v));

export const config = {
  env: env.NODE_ENV ?? 'development',
  port: num(env.PORT, 8080),
  db: {
    host: env.DB_HOST ?? '127.0.0.1',
    port: num(env.DB_PORT, 3306),
    user: env.DB_USER ?? 'root',
    password: env.DB_PASSWORD ?? '',
    database: env.DB_NAME ?? 'on_tap_trac_nghiem_rag',
    timezone: env.DB_TIMEZONE ?? '+07:00',
    connectionLimit: num(env.DB_POOL, 10),
  },
  jwt: {
    secret: env.JWT_SECRET ?? 'dev-only-secret-change-me-please-0123456789',
    accessTtl: env.JWT_ACCESS_TTL ?? '15m',
    refreshTtlDays: num(env.REFRESH_TTL_DAYS, 30),
  },
  bcryptRounds: num(env.BCRYPT_ROUNDS, 10),
  cors: (env.CORS_ORIGINS ?? 'http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174').split(',').map((s) => s.trim()).filter(Boolean),
  seed: {
    adminCode: env.ADMIN_CODE ?? 'AD001',
    adminEmail: (env.ADMIN_EMAIL ?? 'admin@edusmart.ai').toLowerCase(),
    adminPassword: env.ADMIN_PASSWORD ?? 'Admin@12345',
  },
  qdrant: {
    url: env.QDRANT_URL ?? '',
    apiKey: env.QDRANT_API_KEY ?? '',
    collection: env.QDRANT_COLLECTION ?? 'doan_tai_lieu',
  },
};

if (config.jwt.secret.length < 32) {
  throw new Error('JWT_SECRET phải dài tối thiểu 32 ký tự');
}
if (!/^[+-]\d{2}:\d{2}$/.test(config.db.timezone)) {
  throw new Error('DB_TIMEZONE phải có dạng +07:00');
}
