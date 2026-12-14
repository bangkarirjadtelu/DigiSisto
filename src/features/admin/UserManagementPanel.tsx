import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { StatusBadge } from '@/components/ui/Badge';
import { Button, PrimaryButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, TableHeader } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
import { FormField } from '@/components/ui/FormField';
import { Icon } from '@/components/ui/Icon';
import { Input } from '@/components/ui/Input';
import { LoadingState } from '@/components/ui/LoadingState';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { SOTK_UNITS } from '@/constants/sotk';
import { useWorkforce } from '@/context/WorkforceContext';
import { ApiError, apiRequest } from '@/services/api';

interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  nip: string | null;
  unitCode: string | null;
  isActive: boolean;
  roleCode: 'super_admin' | 'admin_sdm' | 'operator' | 'viewer';
  roleName: string;
  lastLoginAt: string | null;
}

const ROLE_OPTIONS = [
  { value: 'super_admin', label: 'Super Admin' },
  { value: 'admin_sdm', label: 'Admin SDM' },
  { value: 'operator', label: 'Operator Unit' },
  { value: 'viewer', label: 'Viewer (Baca Saja)' },
];

export function UserManagementPanel() {
  const { notify } = useWorkforce();
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [nip, setNip] = useState('');
  const [roleCode, setRoleCode] = useState<'super_admin' | 'admin_sdm' | 'operator' | 'viewer'>('operator');
  const [unitCode, setUnitCode] = useState('');
  const [password, setPassword] = useState('');

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<{ ok: boolean; users: AdminUserRow[] }>('/api/users');
      setUsers(res.users);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal memuat daftar pengguna.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setFormError('');
    try {
      await apiRequest('/api/users', {
        method: 'POST',
        body: {
          name: name.trim(),
          email: email.trim(),
          nip: nip.trim() || null,
          roleCode,
          unitCode: roleCode === 'operator' && unitCode ? unitCode : null,
          password,
        },
      });
      setAddOpen(false);
      setName('');
      setEmail('');
      setNip('');
      setUnitCode('');
      setPassword('');
      notify('Pengguna baru berhasil ditambahkan.');
      await loadUsers();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Gagal menambahkan pengguna.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (user: AdminUserRow) => {
    try {
      await apiRequest(`/api/users/${encodeURIComponent(user.id)}`, {
        method: 'PATCH',
        body: { isActive: !user.isActive },
      });
      notify(`Akun ${user.name} berhasil ${!user.isActive ? 'diaktifkan' : 'dinonaktifkan'}.`);
      await loadUsers();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Gagal memperbarui status akun.');
    }
  };

  return (
    <Card className="overflow-hidden">
      <div className="ds-card-header">
        <div>
          <h2 className="text-sm font-semibold text-text-primary">Manajemen Pengguna & Hak Akses (RBAC)</h2>
          <p className="text-xs text-text-secondary">
            Kelola akun pengelola, role, serta pembatasan unit kerja Operator.
          </p>
        </div>
        <PrimaryButton size="sm" onClick={() => setAddOpen(true)}>
          <Icon name="plus" className="h-4! w-4!" />
          Tambah Pengguna
        </PrimaryButton>
      </div>

      {error && (
        <div role="alert" className="ds-alert-error m-4">
          {error}
        </div>
      )}

      {loading ? (
        <LoadingState label="Memuat daftar pengguna..." />
      ) : users.length === 0 ? (
        <EmptyState message="Belum ada pengguna terdaftar." />
      ) : (
        <div className="ds-table-scroll">
          <DataTable density="compact" className="min-w-[820px]">
            <thead>
              <tr>
                {['No', 'Nama', 'Email', 'NIP', 'Role', 'Unit', 'Status', 'Aksi'].map((h, i) => (
                  <TableHeader key={h} className={i === 0 ? 'w-11 pl-4! text-center' : ''}>
                    {h}
                  </TableHeader>
                ))}
              </tr>
            </thead>
            <tbody>
              {users.map((u, idx) => (
                <tr key={u.id}>
                  <td className="pl-4! text-center text-text-secondary tabular-nums">{idx + 1}</td>
                  <td className="font-semibold text-text-primary">{u.name}</td>
                  <td className="text-text-secondary">{u.email}</td>
                  <td className="tabular-nums text-text-secondary">{u.nip || '—'}</td>
                  <td>
                    <StatusBadge tone="primary">{u.roleName}</StatusBadge>
                  </td>
                  <td className="text-text-secondary">{u.unitCode || 'Semua Unit'}</td>
                  <td>
                    <StatusBadge tone={u.isActive ? 'green' : 'gray'}>
                      {u.isActive ? 'Aktif' : 'Nonaktif'}
                    </StatusBadge>
                  </td>
                  <td>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void handleToggleActive(u)}
                    >
                      {u.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </div>
      )}

      {addOpen && (
        <Modal title="Tambah Akun Pengguna" onClose={() => !submitting && setAddOpen(false)}>
          <form onSubmit={handleCreateUser} className="space-y-4">
            {formError && (
              <div role="alert" className="ds-alert-error">
                {formError}
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Nama Lengkap" htmlFor="u-name">
                <Input id="u-name" required value={name} onChange={(e) => setName(e.target.value)} />
              </FormField>
              <FormField label="Email" htmlFor="u-email">
                <Input id="u-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
              </FormField>
              <FormField label="NIP (Opsional)" htmlFor="u-nip">
                <Input id="u-nip" value={nip} onChange={(e) => setNip(e.target.value)} />
              </FormField>
              <FormField label="Role" htmlFor="u-role">
                <Select
                  id="u-role"
                  label="Role"
                  value={roleCode}
                  onChange={(val) => setRoleCode(val as typeof roleCode)}
                  options={ROLE_OPTIONS}
                />
              </FormField>
              {roleCode === 'operator' && (
                <FormField label="Batasan Unit Kerja (Operator)" htmlFor="u-unit">
                  <Select
                    id="u-unit"
                    label="Unit"
                    value={unitCode}
                    onChange={setUnitCode}
                    options={[
                      { value: '', label: 'Semua Unit' },
                      ...SOTK_UNITS.map((u) => ({ value: u, label: u })),
                    ]}
                  />
                </FormField>
              )}
              <FormField
                label="Kata Sandi (min. 10 karakter, huruf & angka)"
                htmlFor="u-pass"
                className="sm:col-span-2"
              >
                <Input
                  id="u-pass"
                  type="password"
                  required
                  minLength={10}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </FormField>
            </div>
            <div className="flex justify-end gap-2 border-t border-border pt-3">
              <Button variant="outline" onClick={() => setAddOpen(false)} disabled={submitting}>
                Batal
              </Button>
              <Button variant="primary" type="submit" loading={submitting}>
                Simpan Pengguna
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </Card>
  );
}
