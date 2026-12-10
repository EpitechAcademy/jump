/**
 * Points this worker at its own clone of the suite's database
 * (`workerDatabases.ts` says why there is one per worker).
 *
 * A setup file runs in the worker before the test file is imported, and
 * `#lib/server/db.ts` reads `DATABASE_URL` when it is first imported, so the
 * singleton every suite shares opens its pool on the clone. The suite's URL
 * comes from the global setup rather than from this process's environment,
 * which this file rewrites: read back, it would name a clone of a clone.
 */
import { inject } from 'vitest';
import { workerDatabaseUrl } from './workerDatabases.ts';

const poolId = process.env.VITEST_POOL_ID;
if (!poolId) {
  throw new Error(
    'VITEST_POOL_ID is unset: this file only runs inside a vitest worker.',
  );
}

process.env.DATABASE_URL = workerDatabaseUrl(
  inject('suiteDatabaseUrl'),
  poolId,
);

// The app's pool is sized for a pod (30). Four workers at that size would hold
// 120 connections on a server whose default ceiling is 100 and which every
// worktree on the machine shares. Ten still covers the suites that hold two or
// three connections at once to watch one wait on the other's lock.
process.env.DB_POOL_MAX ??= '10';
