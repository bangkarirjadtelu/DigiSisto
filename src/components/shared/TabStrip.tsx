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
}: {
  tabs: ReadonlyArray<TabStripItem>;
  activeId: string;
  onChange: (id: string) => void;
  ariaLabel: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="flex flex-wrap items-center gap-1 rounded-xl border border-border bg-surface p-1"
    >
      {tabs.map((tab) => {
        const isActive = activeId === tab.id;
        return (
          <Button
            key={tab.id}
            variant="unstyled"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(tab.id)}
            className={`min-h-9 gap-2 rounded-lg px-3.5 text-xs font-medium transition md:text-sm ${
              isActive
                ? 'bg-primary-soft text-primary font-semibold'
                : 'text-text-secondary hover:bg-surface-warm hover:text-text-primary'
            }`}
          >
            <Icon name={tab.icon} className="h-4! w-4!" />
            {tab.label}
          </Button>
        );
      })}
    </div>
  );
}
