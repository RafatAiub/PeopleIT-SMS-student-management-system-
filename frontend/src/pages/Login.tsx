import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { useAuth } from '../hooks/useAuth';
import {
  Eye,
  EyeOff,
  Lock,
  AlertTriangle,
  AtSign,
  ShieldCheck,
  ArrowLeft,
  MailCheck,
  KeyRound,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { LegalFooterLinks } from './legal/LegalLinks';
import { REMEMBER_ME_KEY } from '../store/authStore';
import { Modal } from '../components/ui/Modal';
import { Button } from '../components/ui/Button';
import { AuthShell, ButtonSpinner } from '../components/auth/AuthShell';
import { authApi, isTwoFactorChallenge, type TwoFactorChallenge } from '../api/auth.api';
import { describeIdentifier, isValidIdentifier } from '../utils/identifier';
import { useT } from '@/i18n';

// 2026-12-21 redesign: one label style, ink links (no blue), no staggered
// fade-ins, every string through t() so Bangla mode is Bangla throughout.
const LABEL = 'block text-sm font-medium text-slate-800 dark:text-slate-200';
const INK_LINK =
  'font-medium text-slate-900 dark:text-white underline underline-offset-4 decoration-slate-300 dark:decoration-white/30 hover:decoration-current transition-colors';
const ALERT_WARN =
  'mb-5 flex items-start gap-2.5 rounded-lg border border-amber-300/60 bg-amber-50 dark:bg-amber-500/10 dark:border-amber-500/30 p-3.5 text-amber-800 dark:text-amber-300';

function formatMmSs(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

const Login = () => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [institutionCode, setInstitutionCode] = useState('');
  const isSuperAdmin = false;
  const [showPassword, setShowPassword] = useState(false);
  const [identifierTouched, setIdentifierTouched] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [rememberMe, setRememberMe] = useState(
    () => localStorage.getItem(REMEMBER_ME_KEY) === '1'
  );
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [lockoutSecondsLeft, setLockoutSecondsLeft] = useState<number | null>(null);

  // Second login step. Holding the challenge in state (rather than routing to
  // a separate page) keeps the half-finished login out of the URL and out of
  // history — a back-button press cannot resurrect it.
  const [challenge, setChallenge] = useState<TwoFactorChallenge | null>(null);
  const [code, setCode] = useState('');
  // The backend accepts the same `code` field for an authenticator/emailed
  // code or an 8-character backup code and figures out which — this toggle
  // is purely a UI affordance to switch the label/placeholder, not a second
  // API contract.
  const [useBackupCode, setUseBackupCode] = useState(false);

  // Set when the backend reports EMAIL_NOT_VERIFIED, so we can offer a resend
  // to the exact address instead of asking the user to type it again.
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);

  const { login, verifyTwoFactor } = useAuth();
  const t = useT();
  const navigate = useNavigate();
  const location = useLocation();

  const identifierRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);

  const identifierInvalid =
    identifierTouched && identifier.trim() !== '' && !isValidIdentifier(identifier);

  // 2026-12-20: the login page no longer lists every school on the platform
  // (privacy). Email/phone are globally unique, so no school code is needed;
  // an optional code box stays behind a link for the rare multi-school case.
  const [showCode, setShowCode] = useState(false);

  useEffect(() => {
    identifierRef.current?.focus();
  }, []);

  // Jump straight to the code box when the challenge appears — retyping is not
  // the point of this screen.
  useEffect(() => {
    if (challenge) codeRef.current?.focus();
  }, [challenge]);

  // Surface an account-lockout countdown pulled from the 423 response
  // (see backend/src/modules/auth/auth.service.ts) instead of just a toast,
  // so the user can see exactly when they can try again without re-submitting.
  useEffect(() => {
    const err: any = login.error;
    const retryAfterSeconds = err?.response?.data?.errors?.retryAfterSeconds;
    if (err?.response?.status === 423 && typeof retryAfterSeconds === 'number') {
      setLockoutSecondsLeft(retryAfterSeconds);
    }
  }, [login.error]);

  // A 403 carrying EMAIL_NOT_VERIFIED is recoverable in place — the response
  // includes the address, so the resend button needs no extra input.
  useEffect(() => {
    const err: any = login.error;
    const errors = err?.response?.data?.errors;
    if (err?.response?.status === 403 && errors?.code === 'EMAIL_NOT_VERIFIED') {
      setUnverifiedEmail(errors.email ?? null);
    }
  }, [login.error]);

  useEffect(() => {
    if (lockoutSecondsLeft === null) return;
    if (lockoutSecondsLeft <= 0) {
      setLockoutSecondsLeft(null);
      return;
    }
    const timer = setTimeout(() => setLockoutSecondsLeft((s) => (s ?? 0) - 1), 1000);
    return () => clearTimeout(timer);
  }, [lockoutSecondsLeft]);

  const handlePasswordKeyEvent = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (typeof e.getModifierState === 'function') {
      setCapsLockOn(e.getModifierState('CapsLock'));
    }
  };

  const goToDestination = () => {
    // B016: never "return" to a sign-in page (a stale `from` kept the URL on /login).
    const raw = location.state?.from?.pathname;
    const from = raw && !/^\/(login|reset-password|verify-email|forgot-password)/.test(raw) ? raw : '/';
    navigate(from, { replace: true });
  };

  // B016: once signed in (this tab or another), leave the sign-in page.
  const signedIn = useAuthStore((st) => st.isAuthenticated && !!st.user);
  useEffect(() => {
    if (signedIn && !challenge) goToDestination();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn, challenge]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setUnverifiedEmail(null);

    if (!isValidIdentifier(identifier)) {
      setIdentifierTouched(true);
      toast.error(t('Enter a valid email address or mobile number'));
      identifierRef.current?.focus();
      return;
    }

    localStorage.setItem(REMEMBER_ME_KEY, rememberMe ? '1' : '0');

    try {
      const result = await login.mutateAsync({
        identifier: identifier.trim(),
        password: password.trim(),
        // Omitted entirely when the portal is left on auto-detect: email and
        // phone are globally unique, so the identifier alone finds the account.
        ...(isSuperAdmin || !institutionCode.trim()
          ? {}
          : { institutionCode: institutionCode.trim() }),
      });

      if (isTwoFactorChallenge(result)) {
        setChallenge(result);
        return;
      }

      goToDestination();
    } catch (err) {
      // Error handling is managed by hook toast notification; focus password
      // for a fast retry since that's the field a wrong-credentials error
      // almost always means the user needs to re-check.
      passwordRef.current?.focus();
      passwordRef.current?.select();
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challenge) return;

    try {
      await verifyTwoFactor.mutateAsync({
        challengeToken: challenge.challengeToken,
        code: code.trim(),
      });
      goToDestination();
    } catch {
      setCode('');
      codeRef.current?.focus();
    }
  };

  /** Abandon the challenge and return to the password form. */
  const cancelChallenge = () => {
    setChallenge(null);
    setCode('');
    setUseBackupCode(false);
    setPassword('');
    passwordRef.current?.focus();
  };

  const handleResendVerification = async () => {
    if (!unverifiedEmail) return;
    setResending(true);
    try {
      const { message } = await authApi.resendVerification(unverifiedEmail);
      toast.success(message);
    } catch (err: any) {
      // A 429 here carries the rate limiter's own friendly, specific
      // sentence (see backend/src/app.ts authEmailLimiter) — show it as-is
      // instead of a generic message that hides *why* it failed.
      toast.error(err?.response?.data?.message || t('Could not send the email. Please try again shortly.'));
    } finally {
      setResending(false);
    }
  };

  const isLockedOut = lockoutSecondsLeft !== null && lockoutSecondsLeft > 0;
  const loginErrorMessage = (login.error as any)?.response?.data?.message as string | undefined;

  // The rate limiter's own message is already a friendly, specific sentence
  // (see backend/src/app.ts authLimiter / twoFactorLimiter) — surface it
  // inline rather than letting it disappear as a passing toast.
  const loginRateLimitMessage =
    (login.error as any)?.response?.status === 429 ? loginErrorMessage : null;
  const twoFactorRateLimitMessage =
    (verifyTwoFactor.error as any)?.response?.status === 429
      ? ((verifyTwoFactor.error as any)?.response?.data?.message as string | undefined)
      : null;

  return (
    <AuthShell liveMessage={loginErrorMessage}>
      <>
        {challenge ? (
          /* ── Step two: two-step verification ──────────────────────────── */
          <>
            <div className="mb-8">
              <ShieldCheck className="w-6 h-6 text-slate-900 dark:text-white mb-4" strokeWidth={1.5} />
              <h2 className="font-display text-2xl font-medium text-slate-900 dark:text-white">
                {t('Two-step verification')}
              </h2>
              <p className="text-slate-500 dark:text-slate-400 text-sm mt-2 leading-relaxed">
                {useBackupCode
                  ? t('Enter one of the 8-character backup codes you saved when you turned this on.')
                  : challenge.method === 'TOTP'
                  ? t('Open your authenticator app and enter the 6-digit code it shows.')
                  : t('We sent a 6-digit code to {to}.', { to: challenge.sentTo ?? t('your email address') })}
              </p>
            </div>

            {twoFactorRateLimitMessage && (
              <div role="alert" className={ALERT_WARN}>
                <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                <p className="text-xs font-medium leading-relaxed">{twoFactorRateLimitMessage}</p>
              </div>
            )}

            <form onSubmit={handleVerifyCode} className="space-y-5" noValidate>
              <div className="space-y-2">
                <label htmlFor="login-code" className={LABEL}>
                  {useBackupCode ? t('Backup code') : t('Verification code')}
                </label>
                <input
                  id="login-code"
                  ref={codeRef}
                  type="text"
                  inputMode="text"
                  autoComplete="one-time-code"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className={`input-field h-12 text-center font-mono font-medium ${
                    useBackupCode ? 'text-base tracking-[0.2em]' : 'text-lg tracking-[0.4em]'
                  }`}
                  placeholder={useBackupCode ? 'XXXX-XXXX' : '000000'}
                  maxLength={20}
                />
                <button
                  type="button"
                  onClick={() => {
                    setUseBackupCode((v) => !v);
                    setCode('');
                    codeRef.current?.focus();
                  }}
                  className={`flex items-center gap-1.5 text-xs pt-1 ${INK_LINK}`}
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  {useBackupCode ? t('Use my verification code instead') : t('Lost your device? Use a backup code')}
                </button>
              </div>

              <button
                type="submit"
                disabled={verifyTwoFactor.isPending || code.trim().length < 4}
                className="btn-primary w-full h-12 justify-center rounded-full text-sm"
              >
                {verifyTwoFactor.isPending ? <ButtonSpinner /> : t('Verify and sign in')}
              </button>

              <button
                type="button"
                onClick={cancelChallenge}
                className="w-full flex items-center justify-center gap-1.5 text-sm text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <ArrowLeft className="w-4 h-4" /> {t('Use a different account')}
              </button>
            </form>
          </>
        ) : (
          /* ── Step one: identifier + password ──────────────────────────── */
          <>
            <div className="mb-8">
              <h2 className="font-display text-2xl font-medium text-slate-900 dark:text-white">{t('Sign in')}</h2>
              <p className="text-slate-500 dark:text-slate-400 text-sm mt-2">
                {t('Use the email or mobile number your school registered.')}
              </p>
            </div>

            {isLockedOut && (
              <div role="alert" className={ALERT_WARN}>
                <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                <p className="text-xs font-medium leading-relaxed">
                  {t('Too many failed attempts. Try again in {time}.', { time: formatMmSs(lockoutSecondsLeft) })}
                </p>
              </div>
            )}

            {loginRateLimitMessage && (
              <div role="alert" className={ALERT_WARN}>
                <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                <p className="text-xs font-medium leading-relaxed">{loginRateLimitMessage}</p>
              </div>
            )}

            {unverifiedEmail && (
              <div
                role="alert"
                className="mb-5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] p-3.5"
              >
                <div className="flex items-start gap-2.5 text-slate-700 dark:text-slate-300">
                  <MailCheck className="w-4 h-4 mt-0.5 shrink-0" />
                  <p className="text-xs leading-relaxed">
                    {t('Confirm your email address before signing in. We sent a link to {email}.', { email: unverifiedEmail })}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleResendVerification}
                  disabled={resending}
                  className={`mt-2.5 ml-6.5 text-xs disabled:opacity-60 ${INK_LINK}`}
                >
                  {resending ? t('Sending…') : t('Send a new link')}
                </button>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-5" noValidate>
              {/* Email or phone */}
              <div className="space-y-2">
                <label htmlFor="login-identifier" className={LABEL}>
                  {t('Email or mobile number')}
                </label>
                <div className="relative">
                  <AtSign className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    id="login-identifier"
                    ref={identifierRef}
                    type="text"
                    autoComplete="username"
                    required
                    aria-invalid={identifierInvalid}
                    aria-describedby={identifierInvalid ? 'identifier-error' : undefined}
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    onBlur={() => setIdentifierTouched(true)}
                    className="input-field h-11 pl-10 text-sm"
                    placeholder="name@school.edu.bd / 017XXXXXXXX"
                  />
                </div>
                {identifierInvalid && (
                  <p id="identifier-error" role="alert" className="text-xs text-red-600 dark:text-red-400">
                    {t(describeIdentifier(identifier))}
                  </p>
                )}
              </div>

              {/* Password */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="login-password" className={LABEL}>
                    {t('Password')}
                  </label>
                  <button type="button" onClick={() => setShowForgotPassword(true)} className={`text-sm ${INK_LINK}`}>
                    {t('Forgot password?')}
                  </button>
                </div>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    id="login-password"
                    ref={passwordRef}
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyUp={handlePasswordKeyEvent}
                    onKeyDown={handlePasswordKeyEvent}
                    className="input-field h-11 pl-10 pr-11 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                    aria-label={showPassword ? t('Hide password') : t('Show password')}
                    title={showPassword ? t('Hide password') : t('Show password')}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {capsLockOn && (
                  <p role="status" className="flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400">
                    <AlertTriangle className="w-3.5 h-3.5" /> {t('Caps Lock is on')}
                  </p>
                )}
              </div>

              {/* Remember me */}
              <label htmlFor="remember-me" className="flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  id="remember-me"
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 dark:border-white/20 accent-[#0a0a0a] dark:accent-white cursor-pointer"
                />
                <span className="text-sm text-slate-700 dark:text-slate-300">{t('Keep me signed in on this device')}</span>
              </label>

              {/* Optional school code — only for someone whose email or phone
                  is used at more than one school. */}
              {showCode && (
                <div className="space-y-2">
                  <label htmlFor="login-school-code" className={LABEL}>
                    {t('School code')} <span className="font-normal text-slate-400">({t('optional')})</span>
                  </label>
                  <input
                    id="login-school-code"
                    type="text"
                    autoComplete="organization"
                    value={institutionCode}
                    onChange={(e) => setInstitutionCode(e.target.value)}
                    className="input-field h-11 text-sm"
                    placeholder={t('EIIN or school code')}
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={login.isPending || isLockedOut}
                className="btn-primary w-full h-12 justify-center rounded-full text-sm"
              >
                {login.isPending ? (
                  <ButtonSpinner />
                ) : isLockedOut ? (
                  t('Try again in {time}', { time: formatMmSs(lockoutSecondsLeft) })
                ) : (
                  t('Sign in')
                )}
              </button>

              {!showCode && (
                <button
                  type="button"
                  onClick={() => setShowCode(true)}
                  className="w-full text-center text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                >
                  {t('Signing in to a specific school? Add the school code')}
                </button>
              )}
            </form>

            <div className="mt-8 border-t border-slate-200 dark:border-white/10 pt-6 text-center">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {t('New school?')}{' '}
                <Link to="/register" className={INK_LINK}>
                  {t('Create a free account')}
                </Link>
              </p>
              <LegalFooterLinks className="mt-4" />
            </div>

            {/* Demo Accounts — local development only, and only when VITE_SHOW_DEMO_ACCOUNTS=true.
                Both checks are compile-time constants, so a production build strips this block. */}
            {import.meta.env.DEV && import.meta.env.VITE_SHOW_DEMO_ACCOUNTS === 'true' && (
              <div className="mt-8 pt-6 border-t border-slate-200 dark:border-white/10 space-y-3">
                <p className="text-xs font-medium text-slate-500 text-center">Demo accounts (dev only)</p>
                <div className="grid grid-cols-2 gap-2 text-left">
                  <div className="bg-slate-50 dark:bg-white/5 p-2.5 rounded-lg border border-slate-200 dark:border-white/10">
                    <span className="text-xs font-medium text-slate-900 dark:text-white block">Super admin</span>
                    <span className="text-[11px] text-slate-600 dark:text-slate-400 block mt-1 font-mono">admin@peopleit.com</span>
                    <span className="text-[11px] text-slate-600 dark:text-slate-400 block font-mono">admin123</span>
                  </div>
                  <div className="bg-slate-50 dark:bg-white/5 p-2.5 rounded-lg border border-slate-200 dark:border-white/10">
                    <span className="text-xs font-medium text-slate-900 dark:text-white block">Teacher</span>
                    <span className="text-[11px] text-slate-600 dark:text-slate-400 block mt-1 font-mono">teacher@peopleit.com</span>
                    <span className="text-[11px] text-slate-600 dark:text-slate-400 block font-mono">admin123</span>
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        <ForgotPasswordModal isOpen={showForgotPassword} onClose={() => setShowForgotPassword(false)} />
      </>
    </AuthShell>
  );
};

/**
 * Requests a reset link. The response is deliberately the same whether or not
 * an account matched, so this modal always shows the same confirmation — do
 * not "helpfully" report an unknown address here.
 */
function ForgotPasswordModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const t = useT();
  const [value, setValue] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  const close = () => {
    onClose();
    // Reset after the closing animation so the content does not flicker.
    setTimeout(() => {
      setValue('');
      setSent(false);
    }, 200);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidIdentifier(value)) {
      toast.error(t('Enter a valid email address or mobile number'));
      return;
    }
    setSending(true);
    try {
      await authApi.forgotPassword(value.trim());
      setSent(true);
    } catch (err: any) {
      // A 429 is not an account-enumeration signal (it fires regardless of
      // whether the address matches an account), so it's safe to surface the
      // rate limiter's own friendly message here.
      toast.error(err?.response?.data?.message || t('Something went wrong. Please try again shortly.'));
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={close} className="max-w-sm">
      {sent ? (
        <>
          <MailCheck className="w-6 h-6 text-slate-900 dark:text-white mb-4" strokeWidth={1.5} />
          <h2 className="font-display text-xl font-medium text-slate-900 dark:text-white mb-2">{t('Check your email')}</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mb-6 leading-relaxed">
            {t('If an account matches those details, we have sent a link to reset your password. It expires in one hour.')}
          </p>
          <Button variant="primary" onClick={close} className="w-full h-11 justify-center rounded-full text-sm">
            {t('Got it')}
          </Button>
        </>
      ) : (
        <form onSubmit={submit} noValidate>
          <h2 className="font-display text-xl font-medium text-slate-900 dark:text-white mb-2">{t('Reset your password')}</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mb-5 leading-relaxed">
            {t('Enter the email address or mobile number on your account and we will send you a link to choose a new password.')}
          </p>
          <div className="relative mb-5">
            <AtSign className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              autoComplete="username"
              autoFocus
              aria-label={t('Email or mobile number')}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className="input-field h-11 pl-10 text-sm"
              placeholder="name@school.edu.bd / 017XXXXXXXX"
            />
          </div>
          <Button
            type="submit"
            variant="primary"
            disabled={sending}
            className="w-full h-11 justify-center rounded-full text-sm"
          >
            {sending ? t('Sending…') : t('Send reset link')}
          </Button>
        </form>
      )}
    </Modal>
  );
}

export default Login;
