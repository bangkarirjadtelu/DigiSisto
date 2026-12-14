import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import {
  buildLegacyLocalStorageExportPayload,
  detectLegacyLocalStorageData,
  dismissLegacyBackupNotice,
} from '@/services/storage';

export function LegacyLocalNotice() {
  const [summary, setSummary] = useState(() => detectLegacyLocalStorageData());

  if (!summary.hasLegacyData || summary.dismissed) {
    return null;
  }

  const handleDownloadBackup = () => {
    const payload = buildLegacyLocalStorageExportPayload();
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `digisisto-local-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleDismiss = () => {
    dismissLegacyBackupNotice();
    setSummary({ ...summary, dismissed: true });
  };

  return (
    <div
      role="status"
      className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-info-border bg-surface-tint px-4 py-2.5 text-xs"
    >
      <div className="flex items-center gap-2 text-text-primary">
        <Icon name="report" className="h-4! w-4! text-primary" />
        <span>
          Ditemukan data lokal versi sebelumnya di browser ({summary.keysPresent.length} penyimpanan). Data lama tidak dihapus otomatis; Anda dapat mengunduh cadangan JSON sebelum menutup pemberitahuan ini.
        </span>
      </div>
      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" onClick={handleDownloadBackup}>
          Unduh Cadangan
        </Button>
        <Button variant="ghost" size="sm" onClick={handleDismiss}>
          Tutup
        </Button>
      </div>
    </div>
  );
}
