import type { ReactNode } from 'react';

export function FormField({
  label,
  htmlFor,
  error,
  hint,
  className = '',
  children,
}: {
  label: string;
  htmlFor?: string;
  error?: string;
  hint?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`ds-form-field ${className}`.trim()}>
      <label className="ds-form-label" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {error ? (
        <span className="ds-form-error" role="alert">
          {error}
        </span>
      ) : hint ? (
        <span className="text-[11px] text-text-secondary">{hint}</span>
      ) : null}
    </div>
  );
}
