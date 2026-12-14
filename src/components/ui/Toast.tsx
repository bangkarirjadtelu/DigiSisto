import { Icon } from '@/components/ui/Icon';
import { useWorkforce } from '@/context/WorkforceContext';
export function Toast() {
    const { toast } = useWorkforce();
    return (<>{toast && <div role="status" className="fixed bottom-6 right-6 z-[70] max-w-md rounded-xl border border-toast-border bg-surface p-5 text-sm shadow-xl"><div className="flex gap-3"><Icon name="check" className="text-primary"/>{toast}</div></div>}</>);
}
