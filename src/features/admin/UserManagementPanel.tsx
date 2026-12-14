import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, TableHeader } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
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
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold">Manajemen Pengguna & Hak Akses (RBAC)</h2>
          <p className="text-xs text-text-secondary">
            Kelola akun pengelola, role, serta pembatasan unit kerja Operator.
          </p>
        </div>
        <Button variant="primary" size="sm" onClick={() => setAddOpen(true)}>
          Tambah Pengguna
        </Button>
      </div>

      {error && (
        <div role="alert" className="m-4 rounded-lg border border-toast-border bg-danger-soft px-4 py-3 text-xs text-danger">
          {error}
        </div>
      )}

      {loading ? (
        <LoadingState label="Memuat daftar pengguna..." />
      ) : users.length === 0 ? (
        <EmptyState message="Belum ada pengguna terdaftar." />
      ) : (
        <div className="overflow-x-auto">
          <DataTable density="compact">
            <thead className="bg-table-header text-[11px] text-text-muted">
              <tr>
                {['Nama', 'Email', 'NIP', 'Role', 'Unit', 'Status', 'Aksi'].map((h) => (
                  <TableHeader key={h} className="whitespace-nowrap py-2.5 font-semibold">
                    {h}
                  </TableHeader>
                ))}
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-t border-border hover:bg-surface-warm">
                  <td className="font-medium">{u.name}</td>
                  <td className="text-xs text-text-muted">{u.email}</td>
                  <td className="text-xs">{u.nip || '—'}</td>
                  <td>
                    <Badge tone="primary">{u.roleName}</Badge>
                  </td>
                  <td className="text-xs">{u.unitCode || 'Semua Unit'}</td>
                  <td>
                    <Badge tone={u.isActive ? 'green' : 'gray'}>
                      {u.isActive ? 'Aktif' : 'Nonaktif'}
                    </Badge>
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
              <div role="alert" className="rounded-lg border border-toast-border bg-danger-soft px-3 py-2 text-xs text-danger">
                {formError}
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-text-secondary" htmlFor="u-name">
                  Nama Lengkap
                </label>
                <Input id="u-name" required value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-text-secondary" htmlFor="u-email">
                  Email
                </label>
                <Input id="u-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-text-secondary" htmlFor="u-nip">
                  NIP (Opsional)
                </label>
                <Input id="u-nip" value={nip} onChange={(e) => setNip(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-text-secondary" htmlFor="u-role">
                  Role
                </label>
                <Select
                  id="u-role"
                  label="Role"
                  value={roleCode}
                  onChange={(val) => setRoleCode(val as typeof roleCode)}
                  options={ROLE_OPTIONS}
                />
              </div>
              {roleCode === 'operator' && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-text-secondary" htmlFor="u-unit">
                    Batasan Unit Kerja (Operator)
                  </label>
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
                </div>
              )}
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-text-secondary" htmlFor="u-pass">
                  Kata Sandi (min. 10 karakter, huruf & angka)
                </label>
                <Input
                  id="u-pass"
                  type="password"
                  required
                  minLength={10}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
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
