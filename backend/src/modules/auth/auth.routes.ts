import { Router, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { env } from '../../config/env';
import { AppError } from '../../lib/errors';
import { passwordSchema } from '../../lib/password';
import { clientCtx, requireAuth } from '../../lib/request';
import { authenticate } from '../../middleware/auth';
import * as auth from './auth.service';

const COOKIE = 'rtgs_rt';
const router = Router();

const limiter = (limit: number) =>
  rateLimit({ windowMs: 15 * 60_000, limit, standardHeaders: 'draft-7', legacyHeaders: false });

const loginSchema = z.object({ identifier: z.string().min(1).max(254), password: z.string().min(1).max(128) });
const forgotSchema = z.object({ email: z.string().email().max(254) });
const resetSchema = z.object({ token: z.string().min(20).max(200), newPassword: passwordSchema });

const isMobile = (h: string | undefined): boolean => h === 'mobile';

function setRefreshCookie(res: Response, token: string): void {
  res.cookie(COOKIE, token, {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: 'strict',
    path: '/api/auth',
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
  });
}

function respondWithSession(res: Response, mobile: boolean, s: auth.Session): void {
  if (mobile) {
    res.json({ accessToken: s.accessToken, refreshToken: s.refreshToken, expiresIn: s.expiresIn, user: s.user });
    return;
  }
  setRefreshCookie(res, s.refreshToken);
  res.json({ accessToken: s.accessToken, expiresIn: s.expiresIn, user: s.user });
}

router.post('/login', limiter(20), async (req, res) => {
  const body = loginSchema.parse(req.body);
  const session = await auth.login(body, clientCtx(req));
  respondWithSession(res, isMobile(req.get('x-client-type')), session);
});

router.post('/refresh', limiter(60), async (req, res) => {
  const mobile = isMobile(req.get('x-client-type'));
  const token: unknown = mobile ? (req.body as { refreshToken?: unknown })?.refreshToken : req.cookies?.[COOKIE];
  if (typeof token !== 'string' || !token) throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Please sign in again.');
  respondWithSession(res, mobile, await auth.refresh(token, clientCtx(req)));
});

router.post('/logout', async (req, res) => {
  const mobile = isMobile(req.get('x-client-type'));
  const token: unknown = mobile ? (req.body as { refreshToken?: unknown })?.refreshToken : req.cookies?.[COOKIE];
  await auth.logout(typeof token === 'string' ? token : undefined, clientCtx(req));
  res.clearCookie(COOKIE, { path: '/api/auth' });
  res.status(204).end();
});

router.get('/me', authenticate, async (req, res) => {
  res.json(await auth.getMe(requireAuth(req).id));
});

const changeSchema = z.object({ currentPassword: z.string().min(1).max(128), newPassword: passwordSchema });
router.post('/change-password', authenticate, limiter(10), async (req, res) => {
  const body = changeSchema.parse(req.body);
  await auth.changePassword(requireAuth(req).id, body.currentPassword, body.newPassword, clientCtx(req));
  res.clearCookie(COOKIE, { path: '/api/auth' });
  res.json({ message: 'Password changed. Please sign in again.' });
});

router.post('/forgot-password', limiter(5), async (req, res) => {
  const { email } = forgotSchema.parse(req.body);
  await auth.requestPasswordReset(email, clientCtx(req));
  res.status(202).json({ message: 'If that email is registered, a reset link has been sent.' });
});

router.post('/reset-password', limiter(10), async (req, res) => {
  const { token, newPassword } = resetSchema.parse(req.body);
  await auth.completePasswordSetup(token, newPassword, clientCtx(req));
  res.json({ message: 'Password updated. You can now sign in.' });
});

export default router;
