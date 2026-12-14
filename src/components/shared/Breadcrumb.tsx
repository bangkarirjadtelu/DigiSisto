export function Breadcrumb({
  section,
  current,
}: {
  section: string;
  current?: string;
}) {
  return (
    <nav aria-label="Breadcrumb" className="ds-breadcrumb">
      <span>{section}</span>
      {current && (
        <>
          <span aria-hidden="true">/</span>
          <span className="text-text-secondary">{current}</span>
        </>
      )}
    </nav>
  );
}
