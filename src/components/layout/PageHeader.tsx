import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { subtitles, titles } from '@/constants/navigation';
import { useAuth } from '@/context/AuthContext';
import { useWorkforce } from '@/context/WorkforceContext';

export function PageHeader() {
  const { can } = useAuth();
  const { page, navigate, exportData, setAddingEmployee } = useWorkforce();

  const handleExport = () => {
    if (page === 'Jabatan Eksternal') {
      window.dispatchEvent(new CustomEvent('external:export'));
      return;
    }
    exportData();
  };

  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
      <div>
        <div className="mb-1 text-[11px] font-medium text-primary">
          {page === 'Dashboard'
            ? 'OVERVIEW'
            : page === 'Pengaturan Admin'
              ? 'ADMINISTRASI SISTEM'
              : 'MANAJEMEN PENGAWAKAN'}
        </div>
        <h1 className="text-xl font-semibold tracking-[-0.7px]">{titles[page]}</h1>
        <p className="mt-0.5 text-xs text-text-secondary">{subtitles[page]}</p>
      </div>
      <div className="flex gap-2.5">
        {page === 'Pengaturan Admin' ? null : page === 'Master Formasi' ? (
          can('formations:write') && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => window.dispatchEvent(new CustomEvent('formation:add'))}
            >
              <Icon name="plus" className="h-4! w-4!" />
              Tambah Posisi
            </Button>
          )
        ) : (
          <>
            {can('reports:export') && (
              <Button variant="outline" size="sm" onClick={handleExport}>
                <Icon name="download" className="h-4! w-4!" />
                Ekspor Laporan
              </Button>
            )}
            {page === 'Dashboard' && can('import:execute') && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => navigate('Import Excel')}
              >
                <Icon name="upload" className="h-4! w-4!" />
                Import Data
              </Button>
            )}
            {page === 'Data Pegawai' && can('employees:write') && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => setAddingEmployee(true)}
              >
                <Icon name="plus" className="h-4! w-4!" />
                Tambah Pegawai
              </Button>
            )}
            {page === 'Jabatan Eksternal' && can('external:write') && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => window.dispatchEvent(new CustomEvent('external:add'))}
              >
                <Icon name="plus" className="h-4! w-4!" />
                Tambah Jabatan Luar
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
