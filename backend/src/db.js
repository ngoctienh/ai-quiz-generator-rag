import mysql from 'mysql2/promise';
import { config } from './config.js';

export const pool = mysql.createPool({
  host: config.db.host,
  port: config.db.port,
  user: config.db.user,
  password: config.db.password,
  database: config.db.database,
  charset: 'utf8mb4',
  timezone: config.db.timezone,
  decimalNumbers: true,
  waitForConnections: true,
  connectionLimit: config.db.connectionLimit,
});

export async function query(sql, params = [], conn = pool) {
  const [rows] = await conn.query(sql, params);
  return rows;
}

export async function one(sql, params = [], conn = pool) {
  const rows = await query(sql, params, conn);
  return rows[0] ?? null;
}

export async function exec(sql, params = [], conn = pool) {
  const [res] = await conn.query(sql, params);
  return res;
}

export async function tx(fn) {
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const result = await fn(conn);

    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}