import { useState } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useAuth } from '@/context/AuthContext';
import { LoginForm } from '@/features/auth/LoginForm';
import { LoginMascot, type MascotMood } from '@/features/auth/LoginMascot';

export function LoginPage() {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  const fromPath = (location.state as { from?: string } | null)?.from || '/';
  const [mascotMood, setMascotMood] = useState<MascotMood>('idle');

  if (isAuthenticated) {
    return <Navigate to={fromPath === '/login' ? '/' : fromPath} replace />;
  }

  return (
    <div className="ds-auth-split">
      <section aria-label="Identitas visual DigiSisto" className="ds-auth-visual">
        {/* Soft abstract ambient shapes */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full border border-white/10 bg-white/5"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-16 h-72 w-72 rounded-full bg-white/[0.06]"
        />

        <div className="relative z-10 flex items-center justify-between">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-medium tracking-wide text-white/95 backdrop-blur-xs">
            <span className="h-1.5 w-1.5 rounded-full bg-[#E7CDD2]" />
            DigiSisto · SOTK 0337
          </span>
        </div>

        <div className="relative z-10 my-4 flex flex-1 items-center justify-center md:my-0">
          <LoginMascot
            mood={mascotMood}
            className="h-44 w-44 sm:h-52 sm:w-52 md:h-72 md:w-72 lg:h-88 lg:w-88"
          />
        </div>

        <div className="relative z-10 hidden md:block">
          <p className="text-lg font-semibold tracking-[-0.015em] text-white">
            Pengawakan yang tertata.
          </p>
          <p className="mt-1 text-xs text-white/75">
            Data pegawai, formasi, dan proyeksi masa purna dalam satu ruang.
          </p>
        </div>
      </section>

      <main className="ds-auth-form-pane">
        <div className="hidden md:block" aria-hidden="true" />
        <LoginForm onMoodChange={setMascotMood} />
        <footer className="mt-10 text-center text-xs text-text-secondary">
          © 2026 Sistem Pengawakan DigiSisto
        </footer>
      </main>
    </div>
  );
}
