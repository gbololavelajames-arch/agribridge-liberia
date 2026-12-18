import 'dotenv/config';
import { runAdditiveMigrationsAndSeed } from './migrate.ts';
import { getPool } from './index.ts';

async function verify() {
  const status = await runAdditiveMigrationsAndSeed();
  console.log('AgriBridge Liberia — Neon PostgreSQL Verification');
  console.log('Configured:', status.configured);
  console.log('Connected:', status.connected);
  console.log('Public Tables:', status.tablesCount);
  console.log('Counties:', status.countiesCount);
  console.log('Roles:', status.rolesCount);
  console.log('Profiles:', status.profilesCount);
  if (status.error) {
    console.error('Status Note:', status.error);
  }
  const pool = getPool();
  if (pool) {
    await pool.end();
  }
}

verify().catch((err) => {
  console.error('Verification failed:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
