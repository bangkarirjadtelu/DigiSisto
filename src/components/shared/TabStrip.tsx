import type { ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';

export interface TabStripItem {
  id: string;
  label: string;
  icon: string;
}

export function TabStrip({
  tabs,
  activeId,
  onChange,
  ariaLabel,
  actions,
}: {
  tabs: ReadonlyArray<TabStripItem>;
  activeId: string;
  onChange: (id: string) => void;
  ariaLabel: string;
  actions?: ReactNode;
}) {
  return (
    <div className="ds-action-bar">
      <div role="tablist" aria-label={ariaLabel} className="ds-tab-group">
        {tabs.map((tab) => {
          const isActive = activeId === tab.id;
          return (
            <Button
              key={tab.id}
              variant="unstyled"
              role="tab"
              aria-selected={isActive}
              onClick={() => onChange(tab.id)}
              className={`ds-tab ${isActive ? 'ds-tab--active' : ''}`}
            >
              <Icon name={tab.icon} className="h-3.5! w-3.5!" />
              {tab.label}
            </Button>
          );
        })}
      </div>
      {actions && <div className="ds-action-buttons">{actions}</div>}
    </div>
  );
}
