import { Navigate, useSearchParams } from 'react-router';
import { TabStrip } from '@/components/shared/TabStrip';
import { useAuth } from '@/context/AuthContext';
import { AuditLogPanel } from '@/features/admin/AuditLogPanel';
import { UserManagementPanel } from '@/features/admin/UserManagementPanel';

export function AdminPage() {
  const { can } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const canUsers = can('users:read');
  const canAudit = can('audit:read');

  if (!canUsers && !canAudit) {
    return <Navigate to="/" replace />;
  }

  const tabs = [
    ...(canUsers ? [{ id: 'users', label: 'Manajemen Pengguna', icon: 'lock' }] : []),
    ...(canAudit ? [{ id: 'audit', label: 'Audit Log', icon: 'shield' }] : []),
  ];

  const requestedTab = searchParams.get('tab');
  const activeTab =
    tabs.some((t) => t.id === requestedTab) && requestedTab
      ? requestedTab
      : tabs[0]!.id;

  const handleTabChange = (tabId: string) => {
    setSearchParams({ tab: tabId });
  };

  return (
    <div className="space-y-3">
      {tabs.length > 1 && (
        <TabStrip
          ariaLabel="Pengaturan administrator"
          tabs={tabs}
          activeId={activeTab}
          onChange={handleTabChange}
        />
      )}

      {activeTab === 'audit' && canAudit ? <AuditLogPanel /> : <UserManagementPanel />}
    </div>
  );
}
