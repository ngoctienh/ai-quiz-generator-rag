import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const schema = z.object({
  PORT: z.coerce.number().default(4000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  WEB_ORIGIN: z.string().default('http://localhost:5173'),
  JWT_SECRET: z.string().min(24, 'JWT_SECRET phai co it nhat 24 ky tu'),
  JWT_EXPIRES_IN: z.string().default('8h'),
  DB_HOST: z.string().default('127.0.0.1'),
  DB_PORT: z.coerce.number().default(3306),
  DB_NAME: z.string().default('on_tap_trac_nghiem_rag'),
  DB_USER: z.string().default('root'),
  DB_PASSWORD: z.string().default(''),
  AI_SERVICE_URL: z.string().default('http://127.0.0.1:8000'),
  AI_INTERNAL_API_KEY: z.string().default('')
}).superRefine((data, context) => {
  if (data.NODE_ENV === 'production' && !data.AI_INTERNAL_API_KEY) {
    context.addIssue({ code: 'custom', path: ['AI_INTERNAL_API_KEY'], message: 'AI_INTERNAL_API_KEY is required in production' });
  }
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Cau hinh moi truong khong hop le:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
