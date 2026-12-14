
import { createContext, useContext, type ReactNode } from 'react';
import { useWorkforceState } from '@/hooks/useWorkforceState';
type WorkforceState = ReturnType<typeof useWorkforceState>;
const WorkforceContext = createContext<WorkforceState | null>(null);
export function WorkforceProvider({ children }: {
    children: ReactNode;
}) {
    const state = useWorkforceState();
    return <WorkforceContext.Provider value={state}>{children}</WorkforceContext.Provider>;
}
export function useWorkforce() {
    const state = useContext(WorkforceContext);
    if (!state)
        throw new Error('useWorkforce requires WorkforceProvider');
    return state;
}
