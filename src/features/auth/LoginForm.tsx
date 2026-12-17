import { useEffect, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { Button, PrimaryButton } from '@/components/ui/Button';
import { FormField } from '@/components/ui/FormField';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { Input } from '@/components/ui/Input';
import { useAuth } from '@/context/AuthContext';
import type { MascotMood } from '@/features/auth/LoginMascot';

export function LoginForm({
  onMoodChange,
}: {
  onMoodChange?: (mood: MascotMood) => void;
}) {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const fromPath =
    (location.state as { from?: string } | null)?.from &&
    (location.state as { from?: string }).from !== '/login'
      ? (location.state as { from: string }).from
      : '/';

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [focusedField, setFocusedField] = useState<'identifier' | 'password' | null>(null);
  const [showForgotNote, setShowForgotNote] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!onMoodChange) return;
    if (focusedField === 'password') {
      onMoodChange(showPassword ? 'password-visible' : 'password-hidden');
      return;
    }
    if (error) {
      onMoodChange('error');
      return;
    }
    if (focusedField === 'identifier') {
      onMoodChange('identifier');
      return;
    }
    onMoodChange('idle');
  }, [focusedField, showPassword, error, onMoodChange]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const result = await login(identifier, password);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      navigate(fromPath, { replace: true });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[380px]">
      <div className="mb-8">
        <div className="ds-brand mb-7">
          <span className="ds-brand-mark h-10! w-10!">
            <Icon name="building" className="h-5! w-5!" />
          </span>
          <div>
            <p className="ds-brand-title">DigiSisto</p>
            <p className="ds-brand-subtitle">Sistem Pengawakan</p>
          </div>
        </div>

        <h1 className="text-2xl font-bold tracking-[-0.025em] text-text-primary">
          Masuk ke DigiSisto
        </h1>
        <p className="mt-2 text-sm text-text-secondary">
          Gunakan akun institusi terkelola Anda untuk melanjutkan.
        </p>
      </div>

      {error && (
        <div role="alert" className="ds-alert-error mb-5">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        <FormField label="Email atau NIP" htmlFor="login-identifier">
          <Input
            id="login-identifier"
            type="text"
            autoComplete="username"
            required
            disabled={submitting}
            value={identifier}
            onFocus={() => setFocusedField('identifier')}
            onBlur={() => setFocusedField((prev) => (prev === 'identifier' ? null : prev))}
            onChange={(e) => {
              setIdentifier(e.target.value);
              if (error) setError('');
            }}
            placeholder="nama@institusi.ac.id atau NIP"
            className="h-11 bg-surface px-3.5"
          />
        </FormField>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="login-password" className="ds-form-label">
              Kata Sandi
            </label>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowForgotNote((prev) => !prev)}
              className="min-h-0! h-auto px-1 py-0 text-xs font-medium text-primary hover:bg-transparent hover:underline"
            >
              Lupa kata sandi?
            </Button>
          </div>
          <div className="relative">
            <Input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              disabled={submitting}
              value={password}
              onFocus={() => setFocusedField('password')}
              onBlur={() => setFocusedField((prev) => (prev === 'password' ? null : prev))}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) setError('');
              }}
              placeholder="Masukkan kata sandi"
              className="h-11 bg-surface pl-3.5 pr-12"
            />
            <IconButton
              type="button"
              variant="ghost"
              disabled={submitting}
              icon={showPassword ? 'eyeOff' : 'eye'}
              label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute right-0.5 top-0.5 min-h-10 text-text-secondary hover:text-text-primary"
            />
          </div>
          {showForgotNote && (
            <p className="pt-1 text-xs leading-5 text-text-secondary">
              Silakan hubungi Super Admin SDM unit Anda untuk reset kata sandi akun.
            </p>
          )}
        </div>

        <PrimaryButton
          type="submit"
          loading={submitting}
          className="h-11 w-full text-sm font-semibold"
        >
          {submitting ? 'Memverifikasi...' : 'Masuk'}
        </PrimaryButton>
      </form>
    </div>
  );
}
