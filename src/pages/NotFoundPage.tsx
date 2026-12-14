import { Link } from 'react-router';
import { Card } from '@/components/ui/Card';
import { btn } from '@/constants/appearance';

export function NotFoundPage() {
  return (
    <Card className="p-6">
      <h1 className="text-xl font-semibold">Halaman tidak ditemukan</h1>
      <p className="my-4 text-sm text-text-secondary">
        Alamat halaman tidak tersedia.
      </p>
      <Link className={btn} to="/">
        Kembali ke Dashboard
      </Link>
    </Card>
  );
}
