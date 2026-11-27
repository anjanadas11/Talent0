import dotenv from 'dotenv';
import path from 'path';

// Load .env from root or backend
dotenv.config({ path: path.resolve(process.cwd(), '../.env') });
dotenv.config();

const isTest = process.env.NODE_ENV === 'test';
const defaultDbUrl = 'postgresql://postgres:postgres@localhost:5432/talento?schema=public';
const defaultTestDbUrl = 'postgresql://postgres@127.0.0.1:5432/talento_test?schema=public';

export const ENV = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: parseInt(process.env.PORT || '5000', 10),
  API_PREFIX: process.env.API_PREFIX || '/api/v1',
  FRONTEND_URL: process.env.FRONTEND_URL || 'http://localhost:5173',
  ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS || process.env.FRONTEND_URL || 'http://localhost:5173',

  // Security
  JWT_SECRET: process.env.JWT_SECRET || 'dev_super_secret_talento_jwt_access_key_32chars',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '15m',
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || 'dev_super_secret_talento_jwt_refresh_key_32chars',
  JWT_REFRESH_EXPIRES_IN: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  BCRYPT_SALT_ROUNDS: parseInt(process.env.BCRYPT_SALT_ROUNDS || '10', 10),

  // Database
  DATABASE_URL: isTest
    ? (process.env.TEST_DATABASE_URL || defaultTestDbUrl)
    : (process.env.DATABASE_URL || defaultDbUrl),
  TEST_DATABASE_URL: process.env.TEST_DATABASE_URL || defaultTestDbUrl,

  // Admin Bootstrap (Production)
  ADMIN_EMAIL: process.env.ADMIN_EMAIL || '',
  ADMIN_PASSWORD: process.env.ADMIN_PASSWORD || '',

  // Storage
  STORAGE_PROVIDER: process.env.STORAGE_PROVIDER || 'local',
  STORAGE_LOCAL_DIR: process.env.STORAGE_LOCAL_DIR || './uploads',

  // AI
  AI_PROVIDER: process.env.AI_PROVIDER || 'mock',
  OPENAI_API_KEY: process.env.OPENAI_API_KEY || '',
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || '',
};
