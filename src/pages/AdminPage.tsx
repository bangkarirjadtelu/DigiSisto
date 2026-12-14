import { Link, useSearchParams } from 'react-router';
import { TabStrip } from '@/components/shared/TabStrip';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, TableHeader } from '@/components/ui/DataTable';
import { Icon } from '@/components/ui/Icon';
import { useAuth } from '@/context/AuthContext';
import { AuditLogPanel } from '@/features/admin/AuditLogPanel';
import { UserManagementPanel } from '@/features/admin/UserManagementPanel';

const SECURITY_CONTROLS = [
  { label: 'Sesi Autentikasi', value: 'HttpOnly Cookie + Server Session Verification', status: 'Aktif' },
  { label: 'Proteksi CSRF', value: 'Double-Submit Cookie & Header Token (X-CSRF-Token)', status: 'Aktif' },
  { label: 'Hash Kata Sandi', value: 'Salted Key Derivation (scrypt)', status: 'Aktif' },
  { label: 'Pembatasan Percobaan Login', value: 'Rate Limiting per IP & Identifier', status: 'Aktif' },
  { label: 'Jejak Audit Sensitif', value: 'Append-Only Audit Log di Neon PostgreSQL', status: 'Aktif' },
];

export function AdminPage() {
  const { can, session } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const canUsers = can('users:read');
  const canAudit = can('audit:read');

  if (!canUsers && !canAudit) {
    return (
      <Card className="p-8 text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-danger-soft text-danger">
          <Icon name="lock" className="h-6! w-6!" />
        </div>
        <StatusBadge tone="red">403 · Akses Ditolak</StatusBadge>
        <h2 className="mt-3 text-base font-semibold text-text-primary">
          Anda tidak memiliki hak akses ke Pengaturan Administrator
        </h2>
        <p className="mt-1 text-xs text-text-secondary">
          Halaman ini hanya tersedia untuk Super Admin atau pengelola dengan izin manajemen pengguna dan audit log.
        </p>
        <div className="mt-5 flex justify-center">
          <Link to="/" className="ds-btn">
            Kembali ke Dashboard
          </Link>
        </div>
      </Card>
    );
  }

  const tabs = [
    ...(canUsers ? [{ id: 'users', label: 'Manajemen Pengguna', icon: 'lock' }] : []),
    ...(canAudit ? [{ id: 'audit', label: 'Audit Log', icon: 'shield' }] : []),
    { id: 'settings', label: 'Pengaturan Sistem & Keamanan', icon: 'settings' },
  ];

  const requestedTab = searchParams.get('tab');
  const activeTab =
    tabs.some((t) => t.id === requestedTab) && requestedTab
      ? requestedTab
      : tabs[0]!.id;

  const handleTabChange = (tabId: string) => {
    setSearchParams({ tab: tabId });
  };

  return (
    <div className="space-y-3">
      <TabStrip
        ariaLabel="Pengaturan administrator"
        tabs={tabs}
        activeId={activeTab}
        onChange={handleTabChange}
      />

      {activeTab === 'audit' && canAudit ? (
        <AuditLogPanel />
      ) : activeTab === 'settings' ? (
        <div className="grid gap-3 xl:grid-cols-2">
          <Card className="overflow-hidden">
            <div className="ds-card-header">
              <div>
                <h2 className="text-sm font-semibold text-text-primary">Profil Akun & Sesi Aktif</h2>
                <p className="text-xs text-text-secondary">
                  Informasi identitas administrator dan cakupan kewenangan RBAC saat ini.
                </p>
              </div>
              <StatusBadge tone="green">Terverifikasi</StatusBadge>
            </div>
            <div className="p-4">
              <dl className="grid gap-4 sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-text-secondary">Nama Pengelola</dt>
                  <dd className="mt-0.5 text-sm font-semibold text-text-primary">
                    {session?.user.name || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-text-secondary">Email</dt>
                  <dd className="mt-0.5 text-sm font-medium text-text-primary">
                    {session?.user.email || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-text-secondary">Role Sistem</dt>
                  <dd className="mt-1">
                    <StatusBadge tone="primary">{session?.user.roleName || session?.user.role}</StatusBadge>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-text-secondary">Cakupan Unit Kerja</dt>
                  <dd className="mt-0.5 text-sm font-medium text-text-primary">
                    {session?.user.unitCode || 'Seluruh Unit Universitas'}
                  </dd>
                </div>
              </dl>
              {canUsers && (
                <div className="mt-5 border-t border-border pt-3">
                  <Button variant="outline" size="sm" onClick={() => handleTabChange('users')}>
                    Kelola Akun Pengguna
                  </Button>
                </div>
              )}
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="ds-card-header">
              <div>
                <h2 className="text-sm font-semibold text-text-primary">Konfigurasi Keamanan Sistem</h2>
                <p className="text-xs text-text-secondary">
                  Status mekanisme pengamanan API, sesi, dan integritas data pada Vercel & Neon.
                </p>
              </div>
            </div>
            <div className="ds-table-scroll">
              <DataTable density="compact">
                <thead>
                  <tr>
                    <TableHeader>Kontrol Keamanan</TableHeader>
                    <TableHeader>Implementasi</TableHeader>
                    <TableHeader className="text-center">Status</TableHeader>
                  </tr>
                </thead>
                <tbody>
                  {SECURITY_CONTROLS.map((item) => (
                    <tr key={item.label}>
                      <td className="font-semibold text-text-primary">{item.label}</td>
                      <td className="text-text-secondary">{item.value}</td>
                      <td className="text-center">
                        <StatusBadge tone="green">{item.status}</StatusBadge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
            </div>
          </Card>
        </div>
      ) : (
        <UserManagementPanel />
      )}
    </div>
  );
}
