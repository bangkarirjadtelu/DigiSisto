import { useState, type FormEvent } from 'react';
import { PrimaryButton, SecondaryButton } from '@/components/ui/Button';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { units } from '@/constants/navigation';
import { SOTK_LEVELS } from '@/constants/sotk';
import { useAuth } from '@/context/AuthContext';
import { useWorkforce } from '@/context/WorkforceContext';
import type { GenderCode } from '@/utils/gender';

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
  const [gender, setGender] = useState<string>('');
  const [birthDate, setBirthDate] = useState('');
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
        gender: (gender as GenderCode) || null,
        birthDate: birthDate || null,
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
      setGender('');
      setBirthDate('');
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
          <div role="alert" className="ds-alert-error">
            {error}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="NIP" htmlFor="emp-nip">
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
          </FormField>
          <FormField label="Nama Lengkap" htmlFor="emp-name">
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
          </FormField>
          <FormField label="Jabatan Struktural (SOTK 0337)" htmlFor="emp-job">
            <Input
              id="emp-job"
              required
              disabled={submitting}
              value={job}
              onChange={(e) => setJob(e.target.value)}
              placeholder="Contoh: STAF SEKRETARIAT PIMPINAN"
            />
          </FormField>
          <FormField label="Lokasi Kerja" htmlFor="emp-location">
            <Input
              id="emp-location"
              required
              disabled={submitting}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Contoh: URUSAN SEKRETARIAT PIMPINAN"
            />
          </FormField>
          <FormField label="Unit Kerja" htmlFor="emp-unit">
            <Select
              id="emp-unit"
              label="Unit kerja pegawai"
              disabled={submitting || Boolean(scopedUnit)}
              value={scopedUnit || unit}
              onChange={setUnit}
              options={scopedUnit ? [scopedUnit] : units.slice(1)}
            />
          </FormField>
          <FormField label="Fungsional (Opsional)" htmlFor="emp-functional">
            <Input
              id="emp-functional"
              disabled={submitting}
              value={functional}
              onChange={(e) => setFunctional(e.target.value)}
              placeholder="Contoh: MADYA 1 / L 3 / GB 3"
            />
          </FormField>
          <FormField label="Level" htmlFor="emp-level">
            <Select
              id="emp-level"
              label="Level organisasi pegawai"
              disabled={submitting}
              value={level}
              onChange={setLevel}
              options={[...SOTK_LEVELS]}
            />
          </FormField>
          <FormField label="Status Pegawai" htmlFor="emp-status">
            <Select
              id="emp-status"
              label="Status kepegawaian"
              disabled={submitting}
              value={status}
              onChange={setStatus}
              options={EMPLOYEE_STATUS_OPTIONS}
            />
          </FormField>
          <FormField label="Tanggal Lahir (Opsional)" htmlFor="emp-birth-date">
            <Input
              id="emp-birth-date"
              type="date"
              max={new Date().toISOString().slice(0, 10)}
              disabled={submitting}
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
            />
          </FormField>
          <FormField label="Jenis Kelamin (Opsional)" htmlFor="emp-gender">
            <Select
              id="emp-gender"
              label="Jenis kelamin"
              disabled={submitting}
              value={gender}
              onChange={setGender}
              options={[
                { value: '', label: '— Belum diisi —' },
                { value: 'L', label: 'L · Laki-laki' },
                { value: 'P', label: 'P · Perempuan' },
              ]}
            />
          </FormField>
        </div>

        <div className="flex justify-end gap-3 border-t border-border pt-3.5">
          <SecondaryButton onClick={handleClose} disabled={submitting}>
            Batal
          </SecondaryButton>
          <PrimaryButton type="submit" loading={submitting}>
            {submitting ? 'Menyimpan...' : 'Simpan Pegawai'}
          </PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}
