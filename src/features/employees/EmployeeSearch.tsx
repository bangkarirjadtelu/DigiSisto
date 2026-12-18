import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingState } from '@/components/ui/LoadingState';
import { SearchInput } from '@/components/ui/SearchInput';
import { apiRequest } from '@/services/api';

export interface SelectableEmployee {
  id: string;
  nip: string;
  name: string;
  unitCode: string;
  structuralPosition: string;
  statusName?: string;
}

export function EmployeeSearch({
  selected,
  onSelect,
  label = 'Cari pegawai berdasarkan nama / NIP',
  hint,
  disabled = false,
}: {
  selected: SelectableEmployee | null;
  onSelect: (employee: SelectableEmployee | null) => void;
  label?: string;
  hint?: string;
  disabled?: boolean;
}) {
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<SelectableEmployee[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      const params = new URLSearchParams();
      params.set('page', '1');
      params.set('pageSize', '15');
      if (query.trim()) params.set('search', query.trim());

      apiRequest<{
        ok: boolean;
        items: Array<{
          id: string;
          nip: string;
          name: string;
          unitCode: string;
          structuralPosition: string;
          statusName?: string;
        }>;
      }>(`/api/employees?${params.toString()}`, { signal: controller.signal })
        .then((res) => {
          setMatches(res.items);
        })
        .catch(() => {
          if (!controller.signal.aborted) setMatches([]);
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 200);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <label className="text-sm font-medium" htmlFor="employee-search">
          {label}
        </label>
        {hint && <span className="text-xs text-text-secondary">{hint}</span>}
      </div>

      <SearchInput
        id="employee-search"
        autoComplete="off"
        disabled={disabled}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Ketik nama atau NIP pegawai..."
        className="border-input-border focus-visible:ring-primary"
      />

      {selected && (
        <div className="mt-2.5 flex items-center justify-between gap-3 rounded-lg border border-border bg-success-soft px-3.5 py-2.5 text-sm text-success-text">
          <div className="min-w-0">
            <p className="truncate font-medium">
              {selected.name}{' '}
              <span className="font-normal text-text-muted">· {selected.nip}</span>
            </p>
            <p className="mt-0.5 text-xs text-text-muted">
              {selected.unitCode} · {selected.structuralPosition}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={() => onSelect(null)}
            className="shrink-0"
          >
            Batalkan
          </Button>
        </div>
      )}

      <div
        aria-label="Hasil pencarian pegawai"
        className="mt-2 max-h-40 divide-y divide-border overflow-y-auto rounded-lg border border-border bg-surface"
      >
        {loading ? (
          <LoadingState label="Mencari pegawai..." />
        ) : matches.length > 0 ? (
          matches.map((e) => {
            const isSelected = selected?.id === e.id;
            return (
              <Button
                key={e.id}
                variant="unstyled"
                disabled={disabled}
                aria-pressed={isSelected}
                onClick={() => onSelect(isSelected ? null : e)}
                className={`flex w-full items-center justify-between gap-3 rounded-none px-3 py-2 text-left text-sm transition ${
                  isSelected ? 'bg-primary-soft text-primary' : 'hover:bg-surface-hover'
                }`}
              >
                <span className="flex min-w-0 flex-1 items-center gap-2.5">
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                      isSelected
                        ? 'border-primary bg-primary text-on-primary'
                        : 'border-input-border bg-surface'
                    }`}
                    aria-hidden="true"
                  >
                    {isSelected && <span className="h-1.5 w-1.5 rounded-full bg-surface" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-text-primary">
                      {e.name}
                    </span>
                    <span className="mt-0.5 block text-xs tabular-nums text-text-secondary">
                      {e.nip}
                    </span>
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <Badge tone="gray">{e.unitCode}</Badge>
                </span>
              </Button>
            );
          })
        ) : (
          <EmptyState
            message="Pegawai tidak ditemukan. Coba nama atau NIP lain."
            className="px-4 py-6 text-xs text-text-secondary"
          />
        )}
      </div>
    </div>
  );
}
