import { Outlet } from 'react-router';
import { AppFooter } from '@/components/layout/AppFooter';
import { AppHeader } from '@/components/layout/AppHeader';
import { PageHeader } from '@/components/layout/PageHeader';
import { FilterBar } from '@/components/shared/FilterBar';
import { LegacyLocalNotice } from '@/components/shared/LegacyLocalNotice';
import { PageContainer } from '@/components/shared/PageContainer';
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
    <div className="ds-app-shell">
      <AppHeader />
      <PageContainer>
        {page !== 'NotFound' && (
          <>
            <PageHeader />
            <FilterBar />
          </>
        )}
        <LegacyLocalNotice />
        <Outlet />
        <AppFooter />
      </PageContainer>
      <Toast />
      <WorkforceDialogs />
      <ImportPreview />
    </div>
  );
}
