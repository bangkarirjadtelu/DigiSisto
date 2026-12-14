import { Breadcrumb } from '@/components/shared/Breadcrumb';
import { Icon } from '@/components/ui/Icon';
import { subtitles, titles } from '@/constants/navigation';
import { useWorkforce } from '@/context/WorkforceContext';

const PAGE_ICON_MAP: Record<string, string> = {
  Dashboard: 'grid',
  'Data Pegawai': 'users',
  'Master Formasi': 'brief',
  'Jabatan Eksternal': 'globe',
  'Pengaturan Admin': 'settings',
};

interface IsoTower {
  cx: number;
  topY: number;
  halfW: number;
  skew: number;
  step: number;
  accent?: boolean;
}

// Back-to-front layered architectural towers matching the DigiSisto skyline motif
const HERO_SKYLINE_TOWERS: ReadonlyArray<IsoTower> = [
  // Back layer
  { cx: 112, topY: 42, halfW: 19, skew: 7, step: 5.5 },
  { cx: 158, topY: 32, halfW: 21, skew: 8, step: 5.5, accent: true },
  { cx: 204, topY: 40, halfW: 19, skew: 7, step: 5.5 },
  { cx: 248, topY: 28, halfW: 22, skew: 8, step: 5.5 },
  { cx: 294, topY: 38, halfW: 20, skew: 7, step: 5.5, accent: true },
  { cx: 342, topY: 30, halfW: 22, skew: 8, step: 5.5 },
  { cx: 390, topY: 36, halfW: 20, skew: 7, step: 5.5, accent: true },
  // Mid layer
  { cx: 90, topY: 56, halfW: 20, skew: 7, step: 5.5 },
  { cx: 136, topY: 48, halfW: 21, skew: 8, step: 5.5, accent: true },
  { cx: 184, topY: 52, halfW: 20, skew: 7, step: 5.5 },
  { cx: 230, topY: 44, halfW: 22, skew: 8, step: 5.5, accent: true },
  { cx: 276, topY: 48, halfW: 21, skew: 8, step: 5.5 },
  { cx: 322, topY: 44, halfW: 22, skew: 8, step: 5.5 },
  { cx: 368, topY: 46, halfW: 21, skew: 8, step: 5.5 },
  // Front layer
  { cx: 118, topY: 64, halfW: 19, skew: 7, step: 5 },
  { cx: 164, topY: 60, halfW: 20, skew: 7, step: 5 },
  { cx: 212, topY: 58, halfW: 20, skew: 7, step: 5, accent: true },
  { cx: 258, topY: 62, halfW: 19, skew: 7, step: 5 },
  { cx: 304, topY: 58, halfW: 21, skew: 7.5, step: 5 },
  { cx: 352, topY: 64, halfW: 19, skew: 7, step: 5 },
  { cx: 398, topY: 56, halfW: 22, skew: 8, step: 5, accent: true },
];

const SKYLINE_BOTTOM_Y = 108;

function HeroSkylineOrnament() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 420 100"
      fill="none"
      preserveAspectRatio="xMaxYMax slice"
      className="ds-page-banner-ornament"
    >
      <defs>
        <linearGradient id="ds-hero-tower-slate" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--color-text-muted)" stopOpacity="0.45" />
          <stop offset="100%" stopColor="var(--color-text-muted)" stopOpacity="0.22" />
        </linearGradient>
        <linearGradient id="ds-hero-tower-maroon" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--color-primary-hover)" stopOpacity="0.58" />
          <stop offset="55%" stopColor="var(--color-chart-mid)" stopOpacity="0.38" />
          <stop offset="100%" stopColor="var(--color-text-muted)" stopOpacity="0.24" />
        </linearGradient>
        <linearGradient id="ds-hero-skyline-fade" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="white" stopOpacity="0" />
          <stop offset="22%" stopColor="white" stopOpacity="0.42" />
          <stop offset="65%" stopColor="white" stopOpacity="0.94" />
          <stop offset="100%" stopColor="white" stopOpacity="1" />
        </linearGradient>
        <mask id="ds-hero-skyline-mask">
          <rect width="420" height="100" fill="url(#ds-hero-skyline-fade)" />
        </mask>
      </defs>

      <g mask="url(#ds-hero-skyline-mask)">
        {HERO_SKYLINE_TOWERS.map((tower, idx) => {
          const leftX = tower.cx - tower.halfW;
          const rightX = tower.cx + tower.halfW;
          const sideTopY = tower.topY + tower.skew;
          const strokeRef = tower.accent
            ? 'url(#ds-hero-tower-maroon)'
            : 'url(#ds-hero-tower-slate)';

          const floorOffsets: number[] = [];
          for (let y = tower.topY + tower.step; y < SKYLINE_BOTTOM_Y; y += tower.step) {
            floorOffsets.push(y);
          }

          return (
            <g key={idx}>
              <polygon
                points={`${leftX},${SKYLINE_BOTTOM_Y} ${leftX},${sideTopY} ${tower.cx},${tower.topY} ${rightX},${sideTopY} ${rightX},${SKYLINE_BOTTOM_Y}`}
                fill="var(--color-surface-warm)"
                fillOpacity="0.96"
              />
              <path
                d={`M${leftX} ${SKYLINE_BOTTOM_Y}V${sideTopY}L${tower.cx} ${tower.topY}L${rightX} ${sideTopY}V${SKYLINE_BOTTOM_Y}M${tower.cx} ${tower.topY}V${SKYLINE_BOTTOM_Y}`}
                stroke={strokeRef}
                strokeWidth="0.72"
              />
              {floorOffsets.map((y) => (
                <path
                  key={y}
                  d={`M${leftX} ${y + tower.skew}L${tower.cx} ${y}L${rightX} ${y + tower.skew}`}
                  stroke={strokeRef}
                  strokeWidth="0.52"
                  strokeOpacity="0.75"
                />
              ))}
            </g>
          );
        })}
      </g>
    </svg>
  );
}

export function PageHeader() {
  const { page } = useWorkforce();

  const breadcrumbSection =
    page === 'Dashboard'
      ? 'OVERVIEW'
      : page === 'Pengaturan Admin'
        ? 'ADMINISTRASI SISTEM'
        : 'MANAJEMEN PENGAWAKAN';

  const iconName = PAGE_ICON_MAP[page] || 'brief';

  return (
    <section className="ds-page-banner" aria-label={titles[page] || page}>
      <HeroSkylineOrnament />

      <div className="ds-page-header-inner">
        <div className="ds-page-header-main">
          <span className="ds-page-icon-box">
            <Icon name={iconName} className="h-5! w-5!" />
          </span>
          <div className="min-w-0">
            <Breadcrumb section={breadcrumbSection} current={titles[page]} />
            <h1 className="ds-page-title">{titles[page]}</h1>
            <p className="ds-page-subtitle">{subtitles[page]}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
