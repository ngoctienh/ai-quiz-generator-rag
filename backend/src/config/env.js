import { config } from '../config.js';

export const env = {
  NODE_ENV: config.env,
  PORT: config.port,
  JWT_SECRET: config.jwt.secret,
  DB_HOST: config.db.host,
  DB_PORT: config.db.port,
  DB_NAME: config.db.database,
  DB_USER: config.db.user,
  DB_PASSWORD: config.db.password,
  AI_SERVICE_URL: process.env.AI_SERVICE_URL || 'http://127.0.0.1:8000',
  AI_INTERNAL_API_KEY: process.env.AI_INTERNAL_API_KEY || '',
};
