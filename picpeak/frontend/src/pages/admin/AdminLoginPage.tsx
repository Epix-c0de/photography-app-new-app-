import React, { useState, useEffect, useRef } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import {
  Lock,
  Mail,
  Eye,
  EyeOff,
  AlertCircle,
  ShieldCheck,
  KeyRound,
  ArrowLeft,
  Cloud,
  CalendarDays,
  Images,
} from 'lucide-react';
import { toast } from 'react-toastify';
import { useTranslation } from 'react-i18next';

import { Button, Input, Card, ReCaptcha, PoweredBy } from '../../components/common';
import { useAdminAuth } from '../../contexts';
import { authService } from '../../services/auth.service';
import { isMfaChallenge } from '../../types';
import { usePublicSettings } from '../../hooks/usePublicSettings';
import { useAdminDarkMode } from '../../contexts/AdminDarkModeContext';
import { resolveLoginLogoClasses } from '../../utils/loginLogoSize';
import { takeRestoreRedirect, RESTORE_RESULT_PATH } from '../../utils/restoreRelogin';
import { getEpixSupabase } from '../../epix/lib/supabase';
import { pickThemedLogo } from '../../utils/themedLogo';

const PHOTOGRAPHER_FEATURES = [
  {
    icon: Images,
    title: 'Galleries & client delivery',
    copy: 'Publish, share and deliver every shoot from one dashboard.',
  },
  {
    icon: CalendarDays,
    title: 'Bookings, packages & payments',
    copy: 'Keep enquiries, schedules and M-Pesa records in sync.',
  },
  {
    icon: Cloud,
    title: 'Cloud storage plan',
    copy: 'See your assigned storage tier and live usage at a glance.',
  },
];

export const AdminLoginPage: React.FC = () => {
  const { t } = useTranslation();
  const { isAuthenticated, login } = useAdminAuth();
  const [searchParams] = useSearchParams();
  // Decided once per sign-in: takeRestoreRedirect() consumes the marker's
  // redirect, and a repeated render must not read it as already used.
  const restoreRedirect = useRef<boolean | null>(null);

  const [formData, setFormData] = useState({
    email: '',
    password: '',
  });
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loginSuccess, setLoginSuccess] = useState(false);
  const [recaptchaToken, setRecaptchaToken] = useState<string | null>(null);

  // Optional PicPeak MFA challenge. Photographers normally go straight from
  // their Supabase session into the dashboard; this step only appears when a
  // migrated account already has an authenticator enrolled.
  const [step, setStep] = useState<'credentials' | 'mfa'>('credentials');
  const [mfaToken, setMfaToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [useRecoveryCode, setUseRecoveryCode] = useState(false);
  const [mfaError, setMfaError] = useState<string | null>(null);

  const { data: settingsData } = usePublicSettings();
  const { isDark } = useAdminDarkMode();

  const companyName = settingsData?.branding_company_name?.trim() || 'Epix';
  const lightLogo = settingsData?.branding_logo_url?.trim();
  const darkLogo = settingsData?.branding_logo_url_dark?.trim();
  const loginFrameEnabled = settingsData?.branding_login_logo_frame_enabled !== false;
  const themedLogo = pickThemedLogo(isDark, lightLogo, darkLogo);
  const logoUrl = loginFrameEnabled ? (lightLogo || darkLogo) : themedLogo;
  const resolvedLogoUrl = logoUrl || '/picpeak-logo-transparent.png';

  // Check for session expired message
  useEffect(() => {
    if (searchParams.get('session') === 'expired') {
      toast.info(t('adminLogin.sessionExpired'));
    }
  }, [searchParams, t]);

  // Redirect if already authenticated or login successful. A restore started
  // in this tab signed the admin out; take them back to its result (once).
  if (isAuthenticated || loginSuccess) {
    if (restoreRedirect.current === null) restoreRedirect.current = takeRestoreRedirect();
    return <Navigate to={restoreRedirect.current ? RESTORE_RESULT_PATH : '/admin/dashboard'} replace />;
  }

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!formData.email) {
      newErrors.email = t('adminLogin.emailRequired');
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = t('adminLogin.invalidEmail');
    }

    if (!formData.password) {
      newErrors.password = t('adminLogin.passwordRequired');
    } else if (formData.password.length < 6) {
      newErrors.password = t('adminLogin.passwordMinLength');
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    toast.dismiss();

    if (!validateForm()) {
      return;
    }

    setIsLoading(true);
    setErrors({});

    let supabase: ReturnType<typeof getEpixSupabase> | null = null;
    try {
      supabase = getEpixSupabase();
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: formData.email.trim(),
        password: formData.password,
        options: recaptchaToken ? { captchaToken: recaptchaToken } : undefined,
      });

      if (signInError) {
        const status = (signInError as { status?: number }).status;
        const message = signInError.message || '';
        if (status === 400 || /invalid login credentials/i.test(message)) {
          setErrors({ form: t('adminLogin.invalidCredentials') });
        } else if (/email not confirmed/i.test(message)) {
          setErrors({
            form: t(
              'adminLogin.emailNotConfirmed',
              'Please confirm your email address, then sign in again.'
            ),
          });
        } else {
          setErrors({ form: message || t('adminLogin.generalError') });
        }
        return;
      }

      if (!data.session?.access_token) {
        throw new Error('Sign-in did not return a session.');
      }

      const response = await authService.adminLoginWithSupabase(data.session.access_token, rememberMe);
      if (isMfaChallenge(response)) {
        setMfaToken(response.mfaToken);
        setMfaCode('');
        setUseRecoveryCode(false);
        setMfaError(null);
        setStep('mfa');
        return;
      }
      login(response.user);
      toast.success(t('adminLogin.loginSuccess'));
      setLoginSuccess(true);
    } catch (error: any) {
      // Never leave a stray Supabase session behind when the dashboard
      // exchange fails (for example a client account, not a photographer).
      if (supabase) {
        try {
          await supabase.auth.signOut();
        } catch {
          // Best effort only; the server-side error is shown below.
        }
      }
      const status = error?.response?.status;
      const serverError = error?.response?.data?.error;
      if (error?.code === 'ERR_NETWORK' || error?.code === 'ERR_CONNECTION_RESET') {
        setErrors({ form: t('adminLogin.networkError') });
      } else if (status === 429) {
        setErrors({ form: t('adminLogin.tooManyAttempts') });
      } else if (status === 403 || status === 401) {
        setErrors({
          form: typeof serverError === 'string' && serverError
            ? serverError
            : t('adminLogin.photographerOnly', 'This account does not have photographer access.'),
        });
      } else if (typeof serverError === 'string' && serverError) {
        setErrors({ form: serverError });
      } else if (error instanceof Error) {
        setErrors({ form: error.message });
      } else {
        setErrors({ form: t('adminLogin.generalError') });
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleInputChange = (field: string) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData(prev => ({ ...prev, [field]: e.target.value }));
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: '' }));
    }
  };

  const backToCredentials = () => {
    setStep('credentials');
    setMfaToken(null);
    setMfaCode('');
    setMfaError(null);
    setUseRecoveryCode(false);
  };

  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    toast.dismiss();

    const code = mfaCode.trim();
    if (!code) {
      setMfaError(t('adminLogin.mfa.codeRequired'));
      return;
    }
    if (!mfaToken) {
      toast.info(t('adminLogin.mfa.sessionExpired'));
      backToCredentials();
      return;
    }

    setIsLoading(true);
    setMfaError(null);

    try {
      const response = await authService.adminLoginMfa({ mfaToken, code });
      login(response.user);
      toast.success(t('adminLogin.loginSuccess'));
      setLoginSuccess(true);
    } catch (error: any) {
      const data = error.response?.data;
      const code = data?.code;
      if (error.response?.status === 423) {
        const retryAfter = data?.retryAfter;
        toast.error(
          retryAfter
            ? t('adminLogin.mfa.lockedRetry', { seconds: retryAfter })
            : t('adminLogin.mfa.locked')
        );
        backToCredentials();
      } else if (code === 'MFA_SESSION_EXPIRED') {
        toast.info(t('adminLogin.mfa.sessionExpired'));
        backToCredentials();
      } else if (code === 'MFA_INVALID') {
        setMfaError(t('adminLogin.mfa.invalidCode'));
      } else {
        setMfaError(data?.error || t('adminLogin.generalError'));
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen flex"
      style={{ backgroundColor: 'var(--color-background, #fafafa)' }}
    >
      {/* Photographer-side story panel (desktop) */}
      <aside
        className="relative hidden lg:flex lg:w-[46%] xl:w-1/2 flex-col justify-between overflow-hidden p-10 xl:p-14 text-white"
        style={{
          background: 'linear-gradient(145deg, #0b0b14 0%, #171528 55%, #221a10 100%)',
        }}
      >
        <div
          aria-hidden="true"
          className="absolute -top-24 -right-24 h-72 w-72 rounded-full blur-3xl"
          style={{ background: 'rgba(212, 175, 55, 0.18)' }}
        />
        <div
          aria-hidden="true"
          className="absolute -bottom-28 -left-20 h-80 w-80 rounded-full blur-3xl"
          style={{ background: 'rgba(99, 102, 241, 0.16)' }}
        />

        <div className="relative z-10 max-w-lg">
          <div
            className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em]"
            style={{
              color: '#f0d060',
              background: 'rgba(212, 175, 55, 0.10)',
              border: '1px solid rgba(212, 175, 55, 0.25)',
            }}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            {t('adminLogin.photographerBadge', 'Photographer portal')}
          </div>

          <h2 className="mt-6 text-4xl xl:text-5xl font-black leading-[1.08] tracking-tight">
            {t(
              'adminLogin.photographerHeadline',
              'Your studio, galleries and cloud storage in one place.'
            )}
          </h2>
          <p className="mt-5 text-base leading-relaxed text-white/60">
            {t(
              'adminLogin.photographerLead',
              'Sign in with the same Epix photographer account you use in the mobile app.'
            )}
          </p>

          <ul className="mt-10 space-y-5">
            {PHOTOGRAPHER_FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <li key={feature.title} className="flex items-start gap-4">
                  <span
                    className="mt-0.5 flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl"
                    style={{
                      color: '#f0d060',
                      background: 'rgba(255, 255, 255, 0.06)',
                      border: '1px solid rgba(255, 255, 255, 0.08)',
                    }}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <span>
                    <span className="block text-sm font-semibold text-white">
                      {feature.title}
                    </span>
                    <span className="mt-1 block text-sm leading-relaxed text-white/50">
                      {feature.copy}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>

        <p className="relative z-10 text-xs text-white/35">
          {companyName} &middot; {t('adminLogin.photographerAccountNote', 'One account for web and mobile')}
        </p>
      </aside>

      {/* Sign-in form */}
      <main className="flex flex-1 items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-md">
          <div className="text-center mb-8">
            {(() => {
              const cls = resolveLoginLogoClasses(settingsData?.branding_login_logo_size);
              const showFrame = settingsData?.branding_login_logo_frame_enabled !== false;
              return showFrame ? (
                <div
                  className={`${cls.frameOuter} mx-auto mb-6 rounded-2xl flex items-center justify-center`}
                  style={{ backgroundColor: '#eee6d2' }}
                >
                  <img
                    src={resolvedLogoUrl}
                    alt={companyName}
                    className={`${cls.frameInner} object-contain`}
                  />
                </div>
              ) : (
                <img
                  src={resolvedLogoUrl}
                  alt={companyName}
                  className={`${cls.bare} object-contain mx-auto mb-6`}
                />
              );
            })()}
            <div
              className="mb-3 inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] lg:hidden"
              style={{
                color: 'var(--color-accent-dark, #8a6d1f)',
                background: 'rgba(212, 175, 55, 0.10)',
              }}
            >
              <Cloud className="h-3.5 w-3.5" />
              {t('adminLogin.photographerBadge', 'Photographer portal')}
            </div>
            <h1
              className="text-3xl font-bold tracking-tight"
              style={{ color: 'var(--color-text, #171717)' }}
            >
              {t('adminLogin.photographerTitle', 'Photographer Sign In')}
            </h1>
            <p
              className="mt-2 text-sm leading-relaxed"
              style={{ color: 'var(--color-text, #171717)', opacity: 0.65 }}
            >
              {t(
                'adminLogin.photographerSubtitle',
                'Use your Epix photographer email and password. No server setup token is needed.'
              )}
            </p>
          </div>

          <Card padding="lg">
            {step === 'credentials' ? (
              <form onSubmit={handleSubmit} className="space-y-6">
                {errors.form && (
                  <div className="bg-danger-soft border border-danger-line rounded-lg p-4 flex items-start gap-3">
                    <AlertCircle className="w-5 h-5 text-danger-text flex-shrink-0 mt-0.5" />
                    <p className="text-sm text-danger-text">{errors.form}</p>
                  </div>
                )}

                <div>
                  <label htmlFor="email" className="block text-sm font-medium text-neutral-700 mb-1">
                    {t('adminLogin.emailLabel')}
                  </label>
                  <Input
                    id="email"
                    type="email"
                    value={formData.email}
                    onChange={handleInputChange('email')}
                    error={errors.email}
                    placeholder={t('adminLogin.emailPlaceholder')}
                    leftIcon={<Mail className="w-5 h-5 text-neutral-400" />}
                    autoComplete="email"
                    autoFocus
                  />
                </div>

                <div>
                  <label htmlFor="password" className="block text-sm font-medium text-neutral-700 mb-1">
                    {t('adminLogin.passwordLabel')}
                  </label>
                  <div className="relative">
                    <Input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      value={formData.password}
                      onChange={handleInputChange('password')}
                      error={errors.password}
                      placeholder={t('adminLogin.passwordPlaceholder')}
                      leftIcon={<Lock className="w-5 h-5 text-neutral-400" />}
                      autoComplete="current-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-3 text-neutral-400 hover:text-neutral-600 transition-colors"
                      tabIndex={-1}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? (
                        <EyeOff className="w-5 h-5" />
                      ) : (
                        <Eye className="w-5 h-5" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <label className="flex items-center">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="w-4 h-4 text-accent border-neutral-300 rounded focus:ring-accent"
                    />
                    <span className="ml-2 text-sm text-neutral-700">{t('adminLogin.rememberMe')}</span>
                  </label>
                </div>

                <ReCaptcha
                  onChange={setRecaptchaToken}
                  onExpired={() => setRecaptchaToken(null)}
                />

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  isLoading={isLoading}
                  className="w-full"
                >
                  {t('adminLogin.signIn')}
                </Button>

                <div className="flex items-center justify-between gap-3 text-sm">
                  <a
                    href="/forgot-password"
                    className="hover:underline"
                    style={{ color: 'var(--color-accent-dark)' }}
                  >
                    {t('adminLogin.forgotPassword', 'Forgot password?')}
                  </a>
                  <a
                    href="/signup"
                    className="hover:underline"
                    style={{ color: 'var(--color-accent-dark)' }}
                  >
                    {t('adminLogin.createPhotographerAccount', 'Create photographer account')}
                  </a>
                </div>

                <p className="text-center text-xs leading-relaxed text-neutral-500">
                  {t(
                    'adminLogin.photographerAccountHint',
                    'Your account is managed in the Epix photographer app. Use those credentials here.'
                  )}
                </p>
              </form>
            ) : (
              <form onSubmit={handleMfaSubmit} className="space-y-6">
                <div className="text-center">
                  <div className="mx-auto mb-3 w-12 h-12 rounded-full flex items-center justify-center bg-accent-soft">
                    <ShieldCheck className="w-6 h-6" style={{ color: 'var(--color-accent-dark)' }} />
                  </div>
                  <h2 className="text-lg font-semibold" style={{ color: 'var(--color-text, #171717)' }}>
                    {t('adminLogin.mfa.title')}
                  </h2>
                  <p className="mt-1 text-sm" style={{ color: 'var(--color-text, #171717)', opacity: 0.7 }}>
                    {useRecoveryCode ? t('adminLogin.mfa.recoverySubtitle') : t('adminLogin.mfa.subtitle')}
                  </p>
                </div>

                {mfaError && (
                  <div className="bg-danger-soft border border-danger-line rounded-lg p-4 flex items-start gap-3">
                    <AlertCircle className="w-5 h-5 text-danger-text flex-shrink-0 mt-0.5" />
                    <p className="text-sm text-danger-text">{mfaError}</p>
                  </div>
                )}

                <div>
                  <label htmlFor="mfa-code" className="block text-sm font-medium text-neutral-700 mb-1">
                    {useRecoveryCode ? t('adminLogin.mfa.recoveryCodeLabel') : t('adminLogin.mfa.codeLabel')}
                  </label>
                  <Input
                    id="mfa-code"
                    type="text"
                    value={mfaCode}
                    onChange={(e) => {
                      setMfaCode(e.target.value);
                      if (mfaError) setMfaError(null);
                    }}
                    placeholder={useRecoveryCode ? t('adminLogin.mfa.recoveryCodePlaceholder') : t('adminLogin.mfa.codePlaceholder')}
                    leftIcon={<KeyRound className="w-5 h-5 text-neutral-400" />}
                    inputMode={useRecoveryCode ? 'text' : 'numeric'}
                    autoComplete="one-time-code"
                    autoFocus
                  />
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  isLoading={isLoading}
                  className="w-full"
                >
                  {t('adminLogin.mfa.verify')}
                </Button>

                <div className="flex items-center justify-between text-sm">
                  <button
                    type="button"
                    onClick={backToCredentials}
                    className="inline-flex items-center gap-1 text-neutral-500 hover:text-neutral-700 transition-colors"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    {t('adminLogin.mfa.back')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUseRecoveryCode((v) => !v);
                      setMfaCode('');
                      setMfaError(null);
                    }}
                    className="hover:underline"
                    style={{ color: 'var(--color-accent-dark)' }}
                  >
                    {useRecoveryCode ? t('adminLogin.mfa.useAuthenticator') : t('adminLogin.mfa.useRecoveryCode')}
                  </button>
                </div>
              </form>
            )}
          </Card>

          <div className="text-center mt-8">
            {settingsData?.branding_support_email && (
              <p className="text-sm" style={{ color: 'var(--color-text, #171717)', opacity: 0.7 }}>
                {t('adminLogin.needHelp')}{' '}
                <a
                  href={`mailto:${settingsData.branding_support_email}`}
                  className="hover:underline"
                  style={{ color: 'var(--color-accent-dark)' }}
                >
                  {settingsData.branding_support_email}
                </a>
              </p>
            )}
            <PoweredBy className="text-xs mt-2" style={{ color: 'var(--color-text, #171717)', opacity: 0.5 }} />
          </div>
        </div>
      </main>
    </div>
  );
};

AdminLoginPage.displayName = 'AdminLoginPage';
