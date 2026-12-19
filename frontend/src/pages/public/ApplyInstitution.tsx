import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Building2, User, Mail, Phone, Lock, AlertTriangle } from 'lucide-react';
import toast from 'react-hot-toast';
import { institutionApplicationApi } from '../../api/institutionApplication.api';
import { authApi } from '../../api/auth.api';
import { useAuthStore } from '../../store/authStore';
import { LogoMark } from '../../components/common/LogoMark';
import { LanguageToggle } from './LanguageToggle';
import { ConsentCheckbox, LegalFooterLinks } from '../legal/LegalLinks';
import { useT } from '@/i18n';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const validateBDMobileNumber = (phone: string): string | null => {
  if (!phone.trim()) return null;

  const digitsOnly = phone.replace(/\D/g, '');

  if (digitsOnly.length < 11) {
    return 'Mobile number must have at least 11 digits (e.g., 01700000000)';
  }

  if (digitsOnly.length > 13) {
    return 'Mobile number cannot exceed 13 digits';
  }

  const has01 = /^01[0-9]{9}$/.test(digitsOnly);
  const has8801 = /^8801[0-9]{9}$/.test(digitsOnly);

  if (!has01 && !has8801) {
    return 'Enter a valid BD mobile number (01XXXXXXXXX or +8801XXXXXXXXX)';
  }

  const secondDigit = has01 ? digitsOnly[2] : digitsOnly[3];
  const validOperators = ['0', '2', '3', '4', '5', '6', '7', '8', '9'];

  if (!validOperators.includes(secondDigit)) {
    return 'Invalid operator. Valid BD operators: GP(017), BL(018), Robi(016), Airtel(016), TeletalkBD(015)';
  }

  return null;
};

const validateInstitutionName = (name: string): string | null => {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length < 2) return 'Institution name must be at least 2 characters';
  if (trimmed.length > 200) return 'Institution name must not exceed 200 characters';
  if (!/^[a-zA-Z0-9\s\-&.,()]*$/.test(trimmed)) return 'Institution name contains invalid characters';
  return null;
};

const validateEIIN = (eiin: string): string | null => {
  const trimmed = eiin.trim();
  if (!trimmed || !/^\d+$/.test(trimmed)) return 'Institution Code / EIIN must be numeric';
  if (trimmed.length < 4 || trimmed.length > 10) return 'Institution Code / EIIN must be 4-10 digits';
  return null;
};

const validateName = (name: string, fieldName: string): string | null => {
  const trimmed = name.trim();
  if (!trimmed) return `${fieldName} is required`;
  if (trimmed.length > 100) return `${fieldName} must not exceed 100 characters`;
  if (!/^[a-zA-Z\s\-']*$/.test(trimmed)) {
    return `${fieldName} should only contain letters, spaces, hyphens, and apostrophes`;
  }
  return null;
};

// 2026-12-20: self-serve sign-up. The school is created on the Free plan at
// once (no approval); "Start my 30-day free trial" also turns on the paid plan.
// The admin is then signed in with the same email + password + school code.
const ApplyInstitution = () => {
  const t = useT();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const setAuth = useAuthStore((s) => s.setAuth);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [wantTrial, setWantTrial] = useState(params.get('plan') !== 'free');
  const [formData, setFormData] = useState({
    institutionName: '',
    slug: '',
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    password: '',
    confirm: '',
  });
  const set = (k: keyof typeof formData, v: string) => setFormData((f) => ({ ...f, [k]: v }));

  const validate = () => {
    const errs: Record<string, string> = {};
    const nameErr = validateInstitutionName(formData.institutionName);
    if (nameErr) errs.institutionName = nameErr;
    const eiinErr = validateEIIN(formData.slug);
    if (eiinErr) errs.slug = eiinErr;
    const first = validateName(formData.firstName, 'First name');
    if (first) errs.firstName = first;
    const last = validateName(formData.lastName, 'Last name');
    if (last) errs.lastName = last;
    if (!formData.email.trim() || !EMAIL_PATTERN.test(formData.email.trim())) {
      errs.email = 'Please enter a valid email address (e.g., name@example.com)';
    }
    if (!formData.phone.trim()) errs.phone = 'Mobile number is required';
    else {
      const phoneErr = validateBDMobileNumber(formData.phone);
      if (phoneErr) errs.phone = phoneErr;
    }
    if (formData.password.length < 8) errs.password = 'Password must be at least 8 characters';
    if (formData.confirm !== formData.password) errs.confirm = 'Passwords do not match';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!consent || !validate()) return;
    setSubmitting(true);
    const email = formData.email.trim().toLowerCase();
    const slug = formData.slug.trim();
    try {
      await institutionApplicationApi.signup({
        institutionName: formData.institutionName.trim(),
        slug,
        firstName: formData.firstName.trim(),
        lastName: formData.lastName.trim(),
        email,
        phone: formData.phone.trim(),
        password: formData.password,
        wantTrial,
      });
    } catch (err: any) {
      const res = err.response;
      const fieldMsg = Array.isArray(res?.data?.errors) ? res.data.errors[0]?.message : null;
      setFormError(fieldMsg || res?.data?.message || t('Could not create your account. Please try again.'));
      setSubmitting(false);
      return;
    }
    try {
      const result = await authApi.login({ identifier: email, password: formData.password, institutionCode: slug });
      if ('requires2FA' in result) {
        navigate('/login');
        return;
      }
      setAuth(result.user, result.accessToken, result.refreshToken);
      toast.success(wantTrial ? t('Your school is ready. Your 30-day free trial has started.') : t('Your school is ready.'));
      navigate('/dashboard');
    } catch {
      // The account exists; only the automatic sign-in failed.
      toast.success(t('Your school is ready. Please sign in.'));
      navigate('/login');
    } finally {
      setSubmitting(false);
    }
  };

  const field = (
    key: keyof typeof formData,
    label: string,
    opts: { type?: string; placeholder?: string; icon?: React.ReactNode; mono?: boolean; autoComplete?: string; inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'] } = {},
  ) => (
    <div>
      <label htmlFor={`su-${key}`} className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
        {label} *
      </label>
      <div className="relative">
        {opts.icon}
        <input
          id={`su-${key}`}
          type={opts.type ?? 'text'}
          value={formData[key]}
          autoComplete={opts.autoComplete}
          inputMode={opts.inputMode}
          onChange={(e) => set(key, key === 'slug' ? e.target.value.replace(/\D/g, '') : e.target.value)}
          placeholder={opts.placeholder}
          aria-invalid={!!errors[key]}
          className={`input-field ${opts.icon ? 'pl-10' : ''} ${opts.mono ? 'font-mono' : ''} ${errors[key] ? 'border-red-500' : ''}`}
        />
      </div>
      {errors[key] && <span className="text-xs text-red-600 mt-1 block">{t(errors[key])}</span>}
    </div>
  );
  const icon = (I: React.ElementType) => <I className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" aria-hidden="true" />;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-surface-900 flex items-center justify-center p-4">
      <LanguageToggle />
      <div className="relative z-10 w-full max-w-lg">
        <div className="text-center mb-8">
          <LogoMark className="w-14 h-14 mx-auto mb-4" />
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900 dark:text-white mb-2">{t('Create your school account')}</h1>
          <p className="text-slate-600 dark:text-slate-400 text-sm">{t('Ready in a minute. No approval needed.')}</p>
        </div>

        <div className="glass-card p-6 sm:p-8">
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {formError && (
              <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-red-300/60 bg-red-50 dark:bg-red-500/10 dark:border-red-500/30 p-3.5 text-red-800 dark:text-red-300">
                <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
                <p className="text-xs font-medium leading-relaxed">
                  {t(formError)}{' '}
                  {/already has an account/.test(formError) && (
                    <Link to="/login" className="underline font-semibold">
                      {t('Sign in')}
                    </Link>
                  )}
                </p>
              </div>
            )}

            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{t('Your school')}</h2>
            {field('institutionName', t('Institution Name'), { icon: icon(Building2), placeholder: t('e.g. Government Science College') })}
            {field('slug', t('Institution Code / EIIN'), { mono: true, inputMode: 'numeric', placeholder: 'e.g. 102030' })}

            <h2 className="text-sm font-semibold text-slate-900 dark:text-white pt-2">{t('You (the school admin)')}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {field('firstName', t('First Name'), { icon: icon(User), autoComplete: 'given-name' })}
              {field('lastName', t('Last Name'), { autoComplete: 'family-name' })}
            </div>
            {field('email', t('Email Address'), { type: 'email', icon: icon(Mail), placeholder: 'you@school.edu.bd', autoComplete: 'email' })}
            {field('phone', t('Your Mobile Number'), { icon: icon(Phone), inputMode: 'tel', placeholder: '01700000000', autoComplete: 'tel' })}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {field('password', t('Password'), { type: 'password', icon: icon(Lock), autoComplete: 'new-password' })}
              {field('confirm', t('Confirm password'), { type: 'password', autoComplete: 'new-password' })}
            </div>

            <label className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 cursor-pointer">
              <input type="checkbox" className="mt-0.5 h-4 w-4" checked={wantTrial} onChange={(e) => setWantTrial(e.target.checked)} />
              <span className="text-sm">
                <span className="block font-semibold text-slate-900 dark:text-white">{t('Start my 30-day free trial of the paid plan')}</span>
                <span className="block text-xs text-slate-600 dark:text-slate-400">
                  {t('Every feature for 30 days. Pay by bKash, Nagad or bank after that, or stay on the Free plan (up to 50 students).')}
                </span>
              </span>
            </label>

            <ConsentCheckbox checked={consent} onChange={setConsent} />

            <button type="submit" disabled={submitting || !consent} className="btn-primary w-full justify-center py-3 text-sm disabled:opacity-60 disabled:cursor-not-allowed">
              {submitting ? t('Creating your account…') : t('Create account')}
            </button>

            <p className="text-center">
              <Link to="/login" className="text-xs font-medium text-slate-700 dark:text-slate-300 underline">
                {t('Already have an account? Sign in')}
              </Link>
            </p>
          </form>
        </div>
        <LegalFooterLinks className="mt-5" />
      </div>
    </div>
  );
};

export default ApplyInstitution;
