import { useWorkforce } from '@/context/WorkforceContext';

export function AppFooter() {
  const { period } = useWorkforce();
  return (
    <footer className="ds-footer">
      <span>© 2026 Sistem Pengawakan DigiSisto. Seluruh hak cipta dilindungi.</span>
      <span>
        Basis data terintegrasi · {period} <span className="mx-2">•</span> Versi 2.0.0
      </span>
    </footer>
  );
}
