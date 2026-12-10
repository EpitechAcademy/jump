/**
 * One database per vitest worker, cloned from the suite's database.
 *
 * The integration suites cannot share one database at the same moment: several
 * read a platform-wide aggregate or delete a whole table on purpose
 * (`adminDigest_Run`, `sync_Request`, the usage rollup), and fixtures stamped
 * with `Date.now()` collide on `Campus.name` when two files start in the same
 * millisecond. They used to run one file at a time for that reason, which cost
 * 95 s of a pull request's wait for 89 files (#569).
 *
 * So the isolation moves from time to space. `scripts/with-test-db.sh` still
 * provisions and migrates the suite's database, which now serves as a
 * TEMPLATE: this global setup clones it once per worker, and
 * `workerDatabase.setup.ts` points each worker at its clone before any suite
 * imports the Prisma singleton. Within a worker, files still run one after the
 * other on one database, which is exactly the contract every suite was written
 * against. Between workers nothing is shared, and nothing outside Postgres was
 * shared in the first place (fake servers bind port 0, storage is mocked,
 * each process launches its own Chrome).
 *
 * The clones are rebuilt on every run, so a run starts from the migrated
 * template rather than from what the previous run left behind. They are not
 * dropped at the end: after a red run, the database the failing file used is
 * still there to read.
 */
import pg from 'pg';
import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  export interface ProvidedContext {
    /** The suite's own database, the template every worker's clone is made from. */
    suiteDatabaseUrl: string;
  }
}

/**
 * The connection string of worker `poolId`'s clone. The name extends the
 * suite's own, so it keeps the `jump_test` marker `assertTestDatabase()` looks
 * for, and two worktrees or two suites never share a clone.
 */
export function workerDatabaseUrl(
  suiteUrl: string,
  poolId: number | string,
): string {
  const url = new URL(suiteUrl);
  url.pathname = `${url.pathname}_w${poolId}`;
  return url.toString();
}

function databaseName(connectionString: string): string {
  return decodeURIComponent(new URL(connectionString).pathname.slice(1));
}

function quoteIdent(name: string): string {
  return `"${name.replaceAll('"', '""')}"`;
}

export default async function setup(project: TestProject): Promise<void> {
  const suiteUrl = process.env.DATABASE_URL;
  if (!suiteUrl?.includes('jump_test')) {
    throw new Error(
      `Refusing to clone ${suiteUrl || '(unset)'}: the integration suites run ` +
        `through \`bun run test:integration\`, which provisions a jump_test database.`,
    );
  }

  // The maintenance database of the same server: a database cannot be cloned
  // through a connection to itself, and the template must have no session open.
  const admin = new URL(suiteUrl);
  admin.pathname = '/postgres';
  const client = new pg.Client({ connectionString: admin.toString() });
  await client.connect();
  try {
    const template = quoteIdent(databaseName(suiteUrl));
    for (let poolId = 1; poolId <= project.config.maxWorkers; poolId++) {
      const clone = quoteIdent(
        databaseName(workerDatabaseUrl(suiteUrl, poolId)),
      );
      // `WITH (FORCE)` ends a session a killed run left open on the clone.
      await client.query(`DROP DATABASE IF EXISTS ${clone} WITH (FORCE)`);
      await client.query(`CREATE DATABASE ${clone} TEMPLATE ${template}`);
    }
  } finally {
    await client.end();
  }

  project.provide('suiteDatabaseUrl', suiteUrl);
}
