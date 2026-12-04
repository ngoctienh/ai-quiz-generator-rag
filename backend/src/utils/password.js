import bcrypt from 'bcryptjs';
import crypto from 'crypto';

export async function hashPassword(password) {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password, hashedPassword) {
  return bcrypt.compare(password, hashedPassword);
}

export async function checkPassword(password, hashedPassword) {
  return bcrypt.compare(password, hashedPassword);
}

export async function checkedPassword(password, hashedPassword) {
  return bcrypt.compare(password, hashedPassword);
}

export function generateTemporaryPassword(length = 10) {
  const chars =
    'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

  const bytes = crypto.randomBytes(length);
  let result = '';

  for (let i = 0; i < length; i++) {
    result += chars[bytes[i] % chars.length];
  }

  return result;
}