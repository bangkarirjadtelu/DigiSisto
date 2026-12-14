import { useEffect } from 'react';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { navItems } from '@/constants/navigation';
import { useAuth } from '@/context/AuthContext';
import { useWorkforce } from '@/context/WorkforceContext';

export function AppHeader() {
  const { session, logout, can } = useAuth();
  const { page, sidebar, setSidebar, navigate } = useWorkforce();
  const canOpenAdmin = can('users:read') || can('audit:read');

  const handleLogout = () => {
    setSidebar(false);
    void logout();
  };

  useEffect(() => {
    if (!sidebar) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSidebar(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [sidebar, setSidebar]);

  return (
    <header className="ds-topnav">
      <div className="ds-topnav-inner">
        <Button
          variant="unstyled"
          onClick={() => navigate('Dashboard')}
          aria-label="DigiSisto Sistem Pengawakan, buka dashboard"
          className="ds-brand"
        >
          <span className="ds-brand-mark">
            <Icon name="building" className="h-4.5! w-4.5!" />
          </span>
          <span className="ds-brand-title">
            DigiSisto
            <span className="ds-brand-subtitle">Sistem Pengawakan</span>
          </span>
        </Button>

        <nav aria-label="Navigasi utama" className="ds-nav-list">
          {navItems.map((item) => {
            const isActive = page === item.label;
            return (
              <Button
                key={item.label}
                variant="unstyled"
                onClick={() => navigate(item.label)}
                aria-current={isActive ? 'page' : undefined}
                className={`ds-nav-link ${isActive ? 'ds-nav-link--active' : ''}`}
              >
                <Icon name={item.icon} className="h-3.5! w-3.5!" />
                {item.label}
              </Button>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5">
          <div className="ds-user-chip">
            <span className="ds-avatar-badge">
              {session?.user.initials ?? 'AD'}
            </span>
            <span className="hidden leading-tight md:block">
              <span className="block text-xs font-semibold text-text-primary">
                {session?.user.name ?? 'Pengelola'}
              </span>
              <span className="block text-[10px] text-text-muted">
                {session?.user.roleName ?? session?.user.role ?? 'Pengguna'}
              </span>
            </span>
          </div>

          {canOpenAdmin && (
            <IconButton
              icon="settings"
              size="sm"
              label="Pengaturan Admin"
              title="Manajemen Pengguna, Keamanan & Audit Log"
              iconClassName="h-3.5! w-3.5!"
              className={`hidden md:flex ${
                page === 'Pengaturan Admin' ? 'border-primary bg-primary-soft text-primary' : ''
              }`.trim()}
              onClick={() => navigate('Pengaturan Admin')}
            />
          )}

          <IconButton
            icon="logout"
            size="sm"
            label="Keluar"
            title="Keluar dari sistem"
            iconClassName="h-3.5! w-3.5!"
            className="hidden md:flex"
            onClick={handleLogout}
          />

          <IconButton
            icon={sidebar ? 'close' : 'grid'}
            size="sm"
            label={sidebar ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
            aria-expanded={sidebar}
            aria-controls="mobile-navigation"
            iconClassName="h-3.5! w-3.5!"
            className="ds-mobile-toggle"
            onClick={() => setSidebar(!sidebar)}
          />
        </div>
      </div>

      <nav
        id="mobile-navigation"
        aria-label="Navigasi layar kecil"
        className={sidebar ? 'ds-mobile-drawer' : 'hidden'}
      >
        <div className="mb-1 flex items-center justify-between border-b border-border pb-2 md:hidden">
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-text-primary">
              {session?.user.name ?? 'Pengelola'}
            </p>
            <p className="truncate text-[11px] text-text-muted">
              {session?.user.roleName ?? session?.user.role ?? 'Pengguna'}
            </p>
          </div>
        </div>
        {navItems.map((item) => (
          <Button
            key={item.label}
            variant="unstyled"
            onClick={() => navigate(item.label)}
            aria-current={page === item.label ? 'page' : undefined}
            className={`min-h-11 justify-start gap-3 rounded-lg px-3 text-left font-medium ${
              page === item.label
                ? 'bg-primary-soft text-primary'
                : 'text-text-muted hover:bg-surface-hover'
            }`}
          >
            <Icon name={item.icon} />
            {item.label}
          </Button>
        ))}
        {canOpenAdmin && (
          <Button
            variant="unstyled"
            onClick={() => navigate('Pengaturan Admin')}
            aria-current={page === 'Pengaturan Admin' ? 'page' : undefined}
            className={`min-h-11 justify-start gap-3 rounded-lg px-3 text-left font-medium ${
              page === 'Pengaturan Admin'
                ? 'bg-primary-soft text-primary'
                : 'text-text-muted hover:bg-surface-hover'
            }`}
          >
            <Icon name="settings" />
            Pengaturan Admin
          </Button>
        )}
        <Button
          variant="unstyled"
          onClick={handleLogout}
          className="min-h-11 justify-start gap-3 rounded-lg px-3 text-left font-medium text-danger hover:bg-danger-soft md:hidden"
        >
          <Icon name="logout" />
          Keluar
        </Button>
      </nav>
    </header>
  );
}

export const TopNavigation = AppHeader;
