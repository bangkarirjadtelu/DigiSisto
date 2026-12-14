export function LoadingState({
  label = 'Memuat data...',
  className = '',
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex items-center justify-center gap-3 p-10 text-sm text-text-secondary ${className}`.trim()}
    >
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary-soft border-t-primary" />
      <span>{label}</span>
    </div>
  );
}
