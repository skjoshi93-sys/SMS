/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import { users } from './schema.ts';

const INITIAL_ADMIN_EMAIL = 'skjoshi93@gmail.com';

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName?: string | null
) {
  try {
    const normalizedEmail = (email || '').trim().toLowerCase();
    const role = normalizedEmail === INITIAL_ADMIN_EMAIL ? 'admin' : 'operator';
    const result = await db
      .insert(users)
      .values({
        uid,
        email: normalizedEmail || `${uid}@firebase.local`,
        displayName: displayName || null,
        role,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: normalizedEmail || `${uid}@firebase.local`,
          ...(displayName ? { displayName } : {}),
          updatedAt: new Date(),
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Failed to synchronize authenticated user.', { cause: error });
  }
}

export async function getUserByUid(uid: string) {
  try {
    const rows = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    return rows[0] || null;
  } catch (error) {
    console.error('Database user lookup failed:', error);
    throw new Error('Failed to retrieve user profile.', { cause: error });
  }
}
