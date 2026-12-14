import { Link } from 'react-router';
import { StatusBadge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { btn } from '@/constants/appearance';

export function NotFoundPage() {
  return (
    <Card className="p-8 text-center">
      <div className="ds-page-icon-box mx-auto mb-4">
        <Icon name="building" className="h-6! w-6!" />
      </div>
      <StatusBadge tone="gray">404 · Halaman Tidak Ditemukan</StatusBadge>
      <h1 className="mt-3 text-xl font-bold text-text-primary">Halaman tidak ditemukan</h1>
      <p className="my-3 text-sm text-text-secondary">
        Alamat halaman yang Anda buka tidak tersedia atau telah dipindahkan.
      </p>
      <div className="mt-5 flex justify-center">
        <Link className={btn} to="/">
          Kembali ke Dashboard
        </Link>
      </div>
    </Card>
  );
}
