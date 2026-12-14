
import { FormationSheet } from '@/features/formations/FormationSheet';
import { useWorkforce } from '@/context/WorkforceContext';
export function FormationsPage() {
    const { setDetail, filteredPositions } = useWorkforce();
    return (<FormationSheet positions={filteredPositions} onDetail={setDetail}/>);
}
