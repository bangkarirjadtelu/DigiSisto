import { Icon } from '@/components/ui/Icon';
import { useWorkforce } from '@/context/WorkforceContext';

export function Toast() {
  const { toast } = useWorkforce();
  if (!toast) return null;

  return (
    <div role="status" className="ds-toast max-w-md">
      <div className="flex items-center gap-2.5">
        <Icon name="check" className="h-4! w-4! text-primary" />
        <span>{toast}</span>
      </div>
    </div>
  );
}
