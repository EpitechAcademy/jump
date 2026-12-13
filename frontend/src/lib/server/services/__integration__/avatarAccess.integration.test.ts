/**
 * `GET /api/avatars/[userId]` serves a photo only to the viewers `readAvatar`
 * admits: its owner, and staff holding a role looking at a member of staff.
 *
 * It used to check only that a session existed, so a talent read an admin's
 * photo by id (#588). Storage answers every key here, so each refusal below is
 * the rule's and not a missing object's.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import type { StaffRole } from '@prisma/client';
import { prisma } from '#lib/server/db.ts';
import { GET } from '../../../../routes/api/avatars/[userId]/+server';
import { assertTestDatabase } from './testDatabase';

vi.mock('#lib/server/infra/storage.ts', () => ({
  getStorage: () => ({
    get: async (key: string) => Buffer.from(key),
  }),
}));

const stamp = Date.now();

type Viewer = {
  user: { id: string } | null;
  staffProfile: { staffRole: StaffRole | null } | null;
};

/** The route, for `viewer`, as the hook hands it over. */
async function fetchAvatar(viewer: Viewer, ownerId: string) {
  try {
    const response = await GET({
      params: { userId: ownerId },
      locals: viewer,
      url: new URL(`http://jump.test/api/avatars/${ownerId}?v=1`),
    } as unknown as Parameters<typeof GET>[0]);
    return {
      status: response.status,
      body: Buffer.from(await response.arrayBuffer()).toString(),
    };
  } catch (err) {
    if (!isHttpError(err)) throw err;
    return { status: err.status, body: null };
  }
}

describe('avatar access (integration)', () => {
  const userIds: string[] = [];
  let admin: Viewer & { user: { id: string } };
  let dev: Viewer & { user: { id: string } };
  let blocked: Viewer & { user: { id: string } };
  let talent: Viewer & { user: { id: string } };
  let parent: Viewer & { user: { id: string } };

  async function account(
    slug: string,
    role: string,
    staffRole?: StaffRole | null,
  ): Promise<Viewer & { user: { id: string } }> {
    const user = await prisma.bauth_user.create({
      data: { email: `avatar-${slug}-${stamp}@epitech.eu`, role },
      select: { id: true },
    });
    userIds.push(user.id);
    if (staffRole === undefined) return { user, staffProfile: null };
    await prisma.staffProfile.create({ data: { userId: user.id, staffRole } });
    return { user, staffProfile: { staffRole } };
  }

  beforeAll(async () => {
    assertTestDatabase();
    admin = await account('admin', 'admin', 'admin');
    dev = await account('dev', 'staff', 'dev');
    blocked = await account('blocked', 'staff', null);
    talent = await account('talent', 'student');
    parent = await account('parent', 'parent');
  });

  afterAll(async () => {
    try {
      await prisma.staffProfile.deleteMany({
        where: { userId: { in: userIds } },
      });
      await prisma.bauth_user.deleteMany({ where: { id: { in: userIds } } });
    } catch {
      // ignore - the test database is disposable
    }
  });

  const photoOf = (id: string) => `avatars/${id}.jpg`;

  it('answers 401 without a session', async () => {
    const anonymous = { user: null, staffProfile: null };
    expect(await fetchAvatar(anonymous, admin.user.id)).toEqual({
      status: 401,
      body: null,
    });
  });

  it("refuses a talent and a guardian a member of staff's photo", async () => {
    for (const viewer of [talent, parent]) {
      expect(await fetchAvatar(viewer, admin.user.id)).toEqual({
        status: 404,
        body: null,
      });
    }
  });

  it('serves every account its own photo', async () => {
    for (const viewer of [admin, dev, blocked, talent, parent]) {
      expect(await fetchAvatar(viewer, viewer.user.id)).toEqual({
        status: 200,
        body: photoOf(viewer.user.id),
      });
    }
  });

  it("serves staff holding a role another member's photo", async () => {
    expect(await fetchAvatar(dev, admin.user.id)).toEqual({
      status: 200,
      body: photoOf(admin.user.id),
    });
    expect(await fetchAvatar(admin, blocked.user.id)).toEqual({
      status: 200,
      body: photoOf(blocked.user.id),
    });
  });

  it("refuses staff the photo of an account that is not staff's", async () => {
    for (const owner of [talent, parent]) {
      expect(await fetchAvatar(admin, owner.user.id)).toEqual({
        status: 404,
        body: null,
      });
    }
  });

  it('refuses a member of staff with no role any photo but their own', async () => {
    expect(await fetchAvatar(blocked, dev.user.id)).toEqual({
      status: 404,
      body: null,
    });
  });
});
