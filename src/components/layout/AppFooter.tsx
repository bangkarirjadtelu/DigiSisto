import { useWorkforce } from '@/context/WorkforceContext';

export function AppFooter() {
  const { period } = useWorkforce();
  return (
    <footer className="mt-4 flex flex-wrap justify-between gap-3 text-xs text-text-secondary">
      <span>© 2026 Sistem Pengawakan DigiSisto. Seluruh hak cipta dilindungi.</span>
      <span>
        Basis data terintegrasi · {period} <span className="mx-2">•</span> Versi 2.0.0
      </span>
    </footer>
  );
}
