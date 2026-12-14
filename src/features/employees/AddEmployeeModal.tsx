import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { units } from '@/constants/navigation';
import { SOTK_LEVELS } from '@/constants/sotk';
import { useAuth } from '@/context/AuthContext';
import { useWorkforce } from '@/context/WorkforceContext';

const EMPLOYEE_STATUS_OPTIONS = [
  'TPA PEGAWAI TETAP',
  'DOSEN PEGAWAI TETAP',
  'TPA PROFESIONAL FULL TIME',
  'DOSEN PROFESIONAL FULL TIME',
  'DOSEN PEGAWAI KONTRAK',
  'TPA PEGAWAI KONTRAK',
  'OUTSOURCE',
];

export function AddEmployeeModal() {
  const { session } = useAuth();
  const { addingEmployee, setAddingEmployee, addEmployee } = useWorkforce();

  const scopedUnit =
    session?.user.role === 'operator' && session.user.unitCode ? session.user.unitCode : null;

  const [nip, setNip] = useState('');
  const [name, setName] = useState('');
  const [job, setJob] = useState('');
  const [unit, setUnit] = useState(scopedUnit || units[1]);
  const [level, setLevel] = useState<string>(SOTK_LEVELS[2]);
  const [location, setLocation] = useState('');
  const [functional, setFunctional] = useState('');
  const [status, setStatus] = useState(EMPLOYEE_STATUS_OPTIONS[0]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!addingEmployee) return null;

  const handleClose = () => {
    if (submitting) return;
    setError('');
    setAddingEmployee(false);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const result = await addEmployee({
        nip,
        name,
        job,
        unit: scopedUnit || unit,
        level,
        location,
        status,
        functional: functional.trim() || '—',
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setNip('');
      setName('');
      setJob('');
      setLocation('');
      setFunctional('');
      setError('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal title="Tambah Data Pegawai" onClose={handleClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div
            role="alert"
            className="rounded-lg border border-toast-border bg-danger-soft px-3.5 py-2.5 text-sm text-danger"
          >
            {error}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-text-secondary" htmlFor="emp-nip">
              NIP
            </label>
            <Input
              id="emp-nip"
              required
              disabled={submitting}
              value={nip}
              onChange={(e) => {
                setNip(e.target.value);
                if (error) setError('');
              }}
              placeholder="Contoh: 26990026-1"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-text-secondary" htmlFor="emp-name">
              Nama Lengkap
            </label>
            <Input
              id="emp-name"
              required
              disabled={submitting}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError('');
              }}
              placeholder="Contoh: BUDI SANTOSO"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-text-secondary" htmlFor="emp-job">
              Jabatan Struktural (SOTK 0337)
            </label>
            <Input
              id="emp-job"
              required
              disabled={submitting}
              value={job}
              onChange={(e) => setJob(e.target.value)}
              placeholder="Contoh: STAF SEKRETARIAT PIMPINAN"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-text-secondary" htmlFor="emp-location">
              Lokasi Kerja
            </label>
            <Input
              id="emp-location"
              required
              disabled={submitting}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Contoh: URUSAN SEKRETARIAT PIMPINAN"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-text-secondary" htmlFor="emp-unit">
              Unit Kerja
            </label>
            <Select
              id="emp-unit"
              label="Unit kerja pegawai"
              disabled={submitting || Boolean(scopedUnit)}
              value={scopedUnit || unit}
              onChange={setUnit}
              options={scopedUnit ? [scopedUnit] : units.slice(1)}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-text-secondary" htmlFor="emp-functional">
              Fungsional (Opsional)
            </label>
            <Input
              id="emp-functional"
              disabled={submitting}
              value={functional}
              onChange={(e) => setFunctional(e.target.value)}
              placeholder="Contoh: MADYA 1 / L 3 / GB 3"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-text-secondary" htmlFor="emp-level">
              Level
            </label>
            <Select
              id="emp-level"
              label="Level organisasi pegawai"
              disabled={submitting}
              value={level}
              onChange={setLevel}
              options={[...SOTK_LEVELS]}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-text-secondary" htmlFor="emp-status">
              Status Pegawai
            </label>
            <Select
              id="emp-status"
              label="Status kepegawaian"
              disabled={submitting}
              value={status}
              onChange={setStatus}
              options={EMPLOYEE_STATUS_OPTIONS}
            />
          </div>
        </div>

        <div className="flex justify-end gap-3 border-t border-border pt-3.5">
          <Button variant="outline" onClick={handleClose} disabled={submitting}>
            Batal
          </Button>
          <Button variant="primary" type="submit" loading={submitting}>
            {submitting ? 'Menyimpan...' : 'Simpan Pegawai'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
