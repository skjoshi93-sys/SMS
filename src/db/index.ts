/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  // eslint-disable-next-line no-var
  var _postgresPool: Pool | undefined;
}

export const createPool = (): Pool => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: process.env.SQL_HOST,
      user: process.env.SQL_USER,
      password: process.env.SQL_PASSWORD,
      database: process.env.SQL_DB_NAME,
      max: 10,
      idleTimeoutMillis: 5000,
      maxLifetimeSeconds: 300,
      connectionTimeoutMillis: 15000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10000,
    });

    global._postgresPool.on('error', (err: Error & { code?: string }) => {
      const msg = err?.message || String(err);
      const code = err?.code || '';
      const isExpectedIdleTermination =
        msg.includes('Connection terminated unexpectedly') ||
        msg.includes('Connection terminated') ||
        code === 'ECONNRESET' ||
        code === 'EPIPE' ||
        code === '57P01' ||
        code === '57P02' ||
        code === '57P03';

      if (isExpectedIdleTermination) {
        // pg-pool automatically evicts the dead idle client; avoid noisy error object dumps during Cloud SQL scale-to-zero
        console.warn(`[CLOUDSQL POOL] Idle client recycled: ${msg}`);
        return;
      }

      console.error('[CLOUDSQL POOL] Unexpected idle client error:', msg);
    });
  }
  return global._postgresPool;
};

const pool = createPool();

export const db = drizzle(pool, { schema });
