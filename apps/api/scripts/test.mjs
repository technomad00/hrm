// Chạy migrate trên DB test (TEST_DATABASE_URL) rồi chạy Jest e2e.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Nạp .env ở gốc repo nếu có (không ghi đè biến đã set).
const envFile = resolve(import.meta.dirname, '../../../.env');
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const url =
  process.env.TEST_DATABASE_URL ||
  'postgresql://hrm:hrm_password@localhost:5432/hrm_test?schema=public';
const env = {
  ...process.env,
  DATABASE_URL: url,
  JWT_SECRET: process.env.JWT_SECRET || 'test-secret-test-secret-test-secret',
  JWT_EXPIRES_IN: '1h',
};

function run(cmd, args) {
  const r = spawnSync(cmd, args, { stdio: 'inherit', env, shell: false });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

run('pnpm', ['exec', 'prisma', 'generate']);
run('pnpm', ['exec', 'prisma', 'migrate', 'deploy']);
run('pnpm', ['exec', 'jest', '--runInBand', ...process.argv.slice(2)]);
