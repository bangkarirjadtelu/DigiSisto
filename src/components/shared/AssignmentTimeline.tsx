import { Badge, type BadgeTone } from '@/components/ui/Badge';

export type TimelineItem = {
  id: string;
  title: string;
  period: string;
  subtitle?: string;
  badge?: {
    label: string;
    tone?: BadgeTone;
  };
  active?: boolean;
};

export function TimelineList({
  items,
  className = '',
}: {
  items: TimelineItem[];
  className?: string;
}) {
  return (
    <div className={`mt-4 space-y-0 ${className}`.trim()}>
      {items.map((item, i) => (
        <div
          key={item.id}
          className={`relative ml-2 border-l-2 border-timeline-border pl-6 ${
            i === items.length - 1 ? 'pb-1' : 'pb-4'
          }`}
        >
          <span
            className={`absolute -left-[7px] top-1 h-3 w-3 rounded-full border-2 border-surface ${
              item.active ? 'bg-primary' : 'bg-timeline-dot'
            }`}
          />
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-medium">{item.title}</h3>
            {item.badge && (
              <Badge tone={item.badge.tone ?? 'green'}>{item.badge.label}</Badge>
            )}
          </div>
          <p className="mt-1 text-xs text-text-secondary">{item.period}</p>
          {item.subtitle && (
            <p className="mt-0.5 text-xs text-text-muted">{item.subtitle}</p>
          )}
        </div>
      ))}
    </div>
  );
}

export const timeline = (position = false) => (
  <TimelineList
    items={[
      {
        id: 'Sekarang',
        title: position ? 'Dr. Andi Pratama, M.Si.' : 'Kepala Bagian Akademik',
        period: '1 Januari 2025 – Sekarang',
        subtitle: 'Fakultas Ekonomi dan Bisnis · Kampus Utama',
        badge: { label: 'Aktif saat ini', tone: 'green' },
        active: true,
      },
      {
        id: '2022',
        title: position ? 'Dr. Hendra Wijaya, M.M.' : 'Kepala Subbagian Akademik',
        period: '1 Juli 2022 – 31 Desember 2024',
        subtitle: 'Fakultas Teknik · Kampus Selatan',
      },
      {
        id: '2019',
        title: position ? 'Periode formasi kosong' : 'Staf Administrasi Akademik',
        period: '1 Maret 2019 – 30 Juni 2022',
        subtitle: 'Biro Administrasi Umum · Gedung Rektorat',
      },
    ]}
  />
);
