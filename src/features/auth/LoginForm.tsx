import { useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { Input } from '@/components/ui/Input';
import { useAuth } from '@/context/AuthContext';

export function LoginForm() {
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
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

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
    <Card className="w-full max-w-md p-6 md:p-8">
      <div className="mb-6 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-on-primary">
            <Icon name="building" className="h-6! w-6!" />
          </span>
          <div>
            <p className="text-sm font-semibold leading-snug">
              Sistem<span className="block text-primary">Pengawakan.</span>
            </p>
          </div>
        </div>
        <Badge tone="green">Autentikasi Terlindungi</Badge>
      </div>

      <div className="mb-6">
        <h1 className="text-xl font-semibold tracking-[-0.5px]">
          Masuk ke Sistem Pengawakan
        </h1>
        <p className="mt-1.5 text-sm text-text-secondary">
          Gunakan akun pengelola terdaftar untuk mengakses dashboard, formasi, dan laporan kepegawaian.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-5 rounded-lg border border-toast-border bg-danger-soft px-4 py-3 text-sm text-danger"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-sm font-medium" htmlFor="login-identifier">
            Email atau NIP
          </label>
          <Input
            id="login-identifier"
            type="text"
            autoComplete="username"
            required
            disabled={submitting}
            value={identifier}
            onChange={(e) => {
              setIdentifier(e.target.value);
              if (error) setError('');
            }}
            placeholder="Masukkan email institusi atau NIP"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium" htmlFor="login-password">
            Kata Sandi
          </label>
          <div className="relative">
            <Input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              disabled={submitting}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) setError('');
              }}
              placeholder="Masukkan kata sandi"
              className="pr-12"
            />
            <IconButton
              type="button"
              variant="ghost"
              disabled={submitting}
              icon={showPassword ? 'eyeOff' : 'eye'}
              label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute right-0 top-0 min-h-11 text-text-secondary hover:text-text-primary"
            />
          </div>
        </div>

        <Button
          type="submit"
          variant="primary"
          loading={submitting}
          className="w-full"
        >
          <Icon name="lock" className="h-4! w-4!" />
          {submitting ? 'Memverifikasi...' : 'Masuk'}
        </Button>
      </form>

      <p className="mt-6 text-center text-xs leading-5 text-text-secondary">
        Akses dikelola secara terpusat oleh Super Admin SDM melalui sesi cookie terenkripsi.
      </p>
    </Card>
  );
}
