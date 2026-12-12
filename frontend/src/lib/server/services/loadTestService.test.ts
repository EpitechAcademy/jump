import { describe, it, expect, vi, beforeEach } from 'vitest';

const env: { secret: string | undefined; outbound: string | undefined } = {
  secret: undefined,
  outbound: undefined,
};
// Getters, so each test's write to `env` reaches the service's import.
vi.mock('$app/env/private', () => ({
  get LOAD_TEST_SECRET() {
    return env.secret;
  },
  get OUTBOUND_MODE() {
    return env.outbound;
  },
}));

const { assertLoadTestAuth } = await import('./loadTestService');

function statusOf(req: Request): number | 'allowed' {
  try {
    assertLoadTestAuth(req);
    return 'allowed';
  } catch (e) {
    return (e as { status: number }).status;
  }
}

const withBearer = (token: string) =>
  new Request('http://localhost/api/test/login-as', {
    headers: { authorization: `Bearer ${token}` },
  });

describe('loadTestService - assertLoadTestAuth', () => {
  beforeEach(() => {
    env.secret = undefined;
    env.outbound = undefined;
  });

  it('refuses access with 404 if secret is unset', () => {
    env.secret = '';
    expect(statusOf(withBearer('secret123'))).toBe(404);
  });

  it('refuses access with 401 if bearer token does not match secret', () => {
    env.secret = 'correct_secret';
    expect(statusOf(withBearer('wrong_secret'))).toBe(401);
  });

  it('grants access when bearer token matches secret', () => {
    env.secret = 'correct_secret';
    expect(statusOf(withBearer('correct_secret'))).toBe('allowed');
  });

  // #577: the secret opens a session on any account, so production refuses
  // it even when someone sets it there.
  it('refuses access with 404 in production, even with the right secret', () => {
    env.secret = 'correct_secret';
    env.outbound = 'real';
    expect(statusOf(withBearer('correct_secret'))).toBe(404);
  });
});
