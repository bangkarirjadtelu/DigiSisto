import { Outlet } from 'react-router';
import { AppFooter } from '@/components/layout/AppFooter';
import { AppHeader } from '@/components/layout/AppHeader';
import { PageHeader } from '@/components/layout/PageHeader';
import { FilterBar } from '@/components/shared/FilterBar';
import { LegacyLocalNotice } from '@/components/shared/LegacyLocalNotice';
import { WorkforceDialogs } from '@/components/shared/WorkforceDialogs';
import { Toast } from '@/components/ui/Toast';
import { WorkforceProvider, useWorkforce } from '@/context/WorkforceContext';
import { ImportPreview } from '@/features/excel-import/ImportPreview';

export function AppLayout() {
  return (
    <WorkforceProvider>
      <LayoutContent />
    </WorkforceProvider>
  );
}

function LayoutContent() {
  const { page } = useWorkforce();

  return (
    <div className="min-h-screen overflow-x-hidden bg-background font-sans text-sm text-text-primary">
      <div className="min-w-0">
        <AppHeader />
        <main className="w-full min-w-0 px-4 py-3 md:px-6 md:py-4">
          {page !== 'NotFound' && (
            <>
              <PageHeader />
              <FilterBar />
            </>
          )}
          <LegacyLocalNotice />
          <Outlet />
          <AppFooter />
        </main>
      </div>
      <Toast />
      <WorkforceDialogs />
      <ImportPreview />
    </div>
  );
}
