import type { Position } from '@/types/workforce';

export function PositionGroupDetails({ position }: { position: Position }) {
  const vacantCount = Math.max(0, position.quota - position.filled);
  const occupancyRate =
    position.quota > 0 ? Math.round((position.filled / position.quota) * 100) : 0;

  return (
    <div>
      <section className="mt-6 rounded-xl border border-border p-5">
        <h3 className="mb-4 text-sm font-semibold">Informasi Unit / Kelompok Formasi</h3>
        <dl className="grid gap-5 md:grid-cols-2">
          {[
            ['Level', position.level],
            ['SOTK terkait', position.sotk || 'SOTK 0337'],
            ['Unit Organisasi', position.unit],
            ['Keterisian', `${occupancyRate}% (${position.active ? 'Aktif' : 'Nonaktif'})`],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="mb-1 text-sm text-text-muted">{k}</dt>
              <dd className="font-medium">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="mt-5 grid grid-cols-3 gap-3">
        {[
          ['Jumlah Formasi', position.quota],
          ['Terisi', position.filled],
          ['Kosong', vacantCount],
        ].map(([label, n]) => (
          <div key={label} className="rounded-lg bg-surface-tint p-3">
            <p className="text-sm text-text-muted">{label}</p>
            <p className="mt-2 text-xl font-semibold text-primary">
              {Number(n).toLocaleString('id-ID')}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
