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
    <header className="border-b border-border bg-surface">
      <div className="flex min-h-[64px] items-center justify-between gap-3 px-4 md:px-6">
        <Button
          variant="unstyled"
          onClick={() => navigate('Dashboard')}
          aria-label="Sistem Pengawakan, buka dashboard"
          className="shrink-0 gap-3 rounded-lg text-left"
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-on-primary">
            <Icon name="building" className="h-6! w-6!" />
          </span>
          <span className="text-sm font-semibold leading-snug">
            Sistem<span className="block text-primary">Pengawakan.</span>
          </span>
        </Button>

        <nav
          aria-label="Navigasi utama"
          className="hidden min-w-0 flex-1 items-center justify-center gap-0.5 overflow-x-auto xl:flex 2xl:gap-1"
        >
          {navItems.map((item) => (
            <Button
              key={item.label}
              variant="unstyled"
              onClick={() => navigate(item.label)}
              aria-current={page === item.label ? 'page' : undefined}
              className={`min-h-10 shrink-0 gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium transition 2xl:min-h-11 2xl:gap-2 2xl:px-3 2xl:text-sm ${
                page === item.label
                  ? 'bg-primary-soft text-primary'
                  : 'text-text-muted hover:bg-background'
              }`}
            >
              <Icon name={item.icon} className="h-4! w-4!" />
              {item.label}
            </Button>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-avatar font-semibold text-primary">
              {session?.user.initials ?? 'AP'}
            </span>
            <span className="hidden text-xs leading-5 2xl:block">
              {session?.user.name ?? 'Pengelola'}
              <span className="block text-text-muted">
                {session?.user.roleName ?? session?.user.role ?? 'Pengguna'}
              </span>
            </span>
          </div>
          {canOpenAdmin && (
            <IconButton
              icon="settings"
              label="Pengaturan Admin"
              title="Manajemen Pengguna & Audit Log"
              className={
                page === 'Pengaturan Admin'
                  ? 'bg-primary-soft text-primary'
                  : 'hidden md:flex'
              }
              onClick={() => navigate('Pengaturan Admin')}
            />
          )}
          <IconButton
            icon="logout"
            label="Keluar"
            className="hidden md:flex"
            onClick={handleLogout}
          />
          <IconButton
            icon={sidebar ? 'close' : 'grid'}
            label={sidebar ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
            aria-expanded={sidebar}
            aria-controls="mobile-navigation"
            className="xl:hidden"
            onClick={() => setSidebar(!sidebar)}
          />
        </div>
      </div>

      <nav
        id="mobile-navigation"
        aria-label="Navigasi layar kecil"
        className={`${
          sidebar ? 'grid' : 'hidden'
        } grid-cols-1 gap-1 border-t border-border p-3 md:grid-cols-3 xl:hidden`}
      >
        {navItems.map((item) => (
          <Button
            key={item.label}
            variant="unstyled"
            onClick={() => navigate(item.label)}
            aria-current={page === item.label ? 'page' : undefined}
            className={`min-h-11 justify-start gap-3 rounded-lg px-3 text-left font-medium ${
              page === item.label
                ? 'bg-primary-soft text-primary'
                : 'text-text-muted hover:bg-background'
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
                : 'text-text-muted hover:bg-background'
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
