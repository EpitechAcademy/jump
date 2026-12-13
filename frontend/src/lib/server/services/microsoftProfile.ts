import { prisma } from '#lib/server/db.ts';
import { getStorage } from '#lib/server/infra/storage.ts';

const PHOTO_SIZE = 96;

export function avatarStorageKey(userId: string): string {
  return `avatars/${userId}.jpg`;
}

/**
 * The avatar of `ownerId` as `viewer` may see it, or null: refused and missing
 * answer alike, so a refused caller learns neither that the account exists nor
 * that it has a photo.
 *
 * Its owner sees it, and so does a member of staff holding a role, provided the
 * owner is staff too. A signed-in session alone is not enough: it let a talent
 * read an admin's photo by id (#588). What is stored here is the Microsoft
 * directory photo `syncMicrosoftAvatar` copies at a staff sign-in, which the
 * whole Epitech tenant already sees in Outlook, and the staff screens show it
 * across campuses (a note's author, a closing's conductor), so the rule has no
 * campus scope. The owner check is what keeps it from reaching any other
 * photo: a talent's or a guardian's, should one ever be stored, stays its
 * owner's until a product rule says who else sees it. A member who loses
 * their role keeps their `StaffProfile`, so their notes keep their face; a
 * deleted member takes it along (`onDelete: Cascade`), and their notes their
 * author (`SetNull`), so no screen asks for that photo any more.
 */
export async function readAvatar(
  viewer: Pick<App.Locals, 'user' | 'staffProfile'>,
  ownerId: string,
): Promise<Buffer | null> {
  if (!viewer.user) return null;
  if (viewer.user.id !== ownerId) {
    if (!viewer.staffProfile?.staffRole) return null;
    const owner = await prisma.staffProfile.findUnique({
      where: { userId: ownerId },
      select: { id: true },
    });
    if (!owner) return null;
  }
  try {
    return await getStorage().get(avatarStorageKey(ownerId));
  } catch {
    return null;
  }
}

// Refresh bauth_user.image from MS Graph. BetterAuth's Microsoft provider
// only fetches the photo on first user creation, so pre-provisioned accounts
// (e.g. seeded via scripts/bootstrap-admins.ts) and subsequent logins never
// pick up profile photo changes. Best-effort: failures must not block login.
export async function syncMicrosoftAvatar(userId: string): Promise<void> {
  try {
    const account = await prisma.bauth_account.findFirst({
      where: { userId, providerId: 'microsoft' },
      select: { accessToken: true },
    });
    if (!account?.accessToken) return;

    const res = await fetch(
      `https://graph.microsoft.com/v1.0/me/photos/${PHOTO_SIZE}x${PHOTO_SIZE}/$value`,
      { headers: { Authorization: `Bearer ${account.accessToken}` } },
    );
    // 404 = user has no Graph photo set; skip silently.
    if (!res.ok) return;

    const buffer = Buffer.from(await res.arrayBuffer());
    await getStorage().save(avatarStorageKey(userId), buffer, 'image/jpeg');

    // Cache-busting token: changes on each sync so the proxy URL stored in
    // bauth_user.image can be served with `immutable` browser caching.
    const v = Date.now().toString(36);
    await prisma.bauth_user.update({
      where: { id: userId },
      data: { image: `/api/avatars/${userId}?v=${v}` },
    });
  } catch (err) {
    console.error('[microsoftProfile] avatar sync failed', err);
  }
}
