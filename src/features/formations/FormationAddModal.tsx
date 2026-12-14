import { useState, type FormEvent } from 'react';
import { PrimaryButton, SecondaryButton } from '@/components/ui/Button';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import {
  DYNAMIC_POSITION_TEMPLATES,
  FORMATION_FACULTIES,
  type DynamicPositionTemplate,
} from '@/constants/formations';
import { useAuth } from '@/context/AuthContext';
import {
  EmployeeSearch,
  type SelectableEmployee,
} from '@/features/employees/EmployeeSearch';

export function FormationAddModal({
  open,
  onClose,
  newGroup,
  newLevel,
  newUnitCode,
  setNewUnitCode,
  newSotkTitle,
  setNewSotkTitle,
  newLocation,
  setNewLocation,
  newEmployee,
  setNewEmployee,
  applyTemplate,
  onSubmit,
  submitting,
}: {
  open: boolean;
  onClose: () => void;
  newGroup: string;
  newLevel: string;
  newUnitCode: string;
  setNewUnitCode: (unit: string) => void;
  newSotkTitle: string;
  setNewSotkTitle: (title: string) => void;
  newLocation: string;
  setNewLocation: (loc: string) => void;
  newEmployee: SelectableEmployee | null;
  setNewEmployee: (emp: SelectableEmployee | null) => void;
  applyTemplate: (template: DynamicPositionTemplate) => void;
  onSubmit: () => Promise<{ ok: true } | { ok: false; error: string }>;
  submitting: boolean;
}) {
  const { session } = useAuth();
  const [error, setError] = useState('');

  if (!open) return null;

  const scopedUnit =
    session?.user.role === 'operator' && session.user.unitCode ? session.user.unitCode : null;

  const currentTemplate =
    DYNAMIC_POSITION_TEMPLATES.find((t) => t.name === newGroup) || DYNAMIC_POSITION_TEMPLATES[0];

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!newLocation.trim()) {
      setError('Lokasi kerja / nama prodi atau CoE wajib diisi.');
      return;
    }
    setError('');
    const res = await onSubmit();
    if (!res.ok) {
      setError(res.error);
    }
  };

  return (
    <Modal title="Tambah Formasi Dinamis (SOTK 0337)" onClose={() => !submitting && onClose()}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="ds-alert-info">
          Penambahan formasi hanya berlaku untuk posisi dinamis:{' '}
          <strong>Kaprodi, Sekprodi, Ketua KK, dan unit CoE</strong>.
        </div>

        {error && (
          <div role="alert" className="ds-alert-error">
            {error}
          </div>
        )}

        <FormField label="Template Kelompok Posisi" htmlFor="dyn-template">
          <Select
            id="dyn-template"
            label="Template kelompok posisi"
            disabled={submitting}
            value={newGroup}
            onChange={(val) => {
              const found = DYNAMIC_POSITION_TEMPLATES.find((t) => t.name === val);
              if (found) applyTemplate(found);
            }}
            options={DYNAMIC_POSITION_TEMPLATES.map((t) => ({ value: t.name, label: t.label }))}
          />
        </FormField>

        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Unit Organisasi" htmlFor="dyn-unit">
            <Select
              id="dyn-unit"
              label="Unit organisasi"
              disabled={submitting || Boolean(scopedUnit)}
              value={scopedUnit || newUnitCode}
              onChange={setNewUnitCode}
              options={scopedUnit ? [scopedUnit] : [...FORMATION_FACULTIES]}
            />
          </FormField>
          <FormField label="Level Posisi" htmlFor="dyn-level">
            <Input id="dyn-level" value={newLevel} disabled readOnly />
          </FormField>
        </div>

        <FormField label="Lokasi Kerja 0337 (Nama Prodi / KK / CoE)" htmlFor="dyn-loc">
          <Input
            id="dyn-loc"
            required
            disabled={submitting}
            value={newLocation}
            onChange={(e) => setNewLocation(e.target.value)}
            placeholder={currentTemplate.placeholder}
          />
        </FormField>

        <FormField label="Nama Lengkap Jabatan SOTK (Opsional)" htmlFor="dyn-sotk">
          <Input
            id="dyn-sotk"
            disabled={submitting}
            value={newSotkTitle}
            onChange={(e) => setNewSotkTitle(e.target.value)}
            placeholder={`${newGroup} ${newLocation || '...'}`}
          />
        </FormField>

        <EmployeeSearch
          label="Penempatan Pegawai Awal (Opsional)"
          selected={newEmployee}
          onSelect={setNewEmployee}
          disabled={submitting}
        />

        <div className="flex justify-end gap-3 border-t border-border pt-4">
          <SecondaryButton disabled={submitting} onClick={onClose}>
            Batal
          </SecondaryButton>
          <PrimaryButton type="submit" loading={submitting}>
            {submitting ? 'Menyimpan...' : 'Simpan Formasi'}
          </PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}
