import type { ComponentPropsWithRef } from 'react';

/** Native input semantics, including the React 19 ref prop; extends centralized input styles. */
export function Input({ className = '', type = 'text', ...props }: ComponentPropsWithRef<'input'>) {
  const baseClass =
    type === 'checkbox'
      ? 'h-5 w-5 accent-primary'
      : type === 'file' || type === 'hidden' || type === 'radio'
        ? ''
        : 'ui-input';

  return <input type={type} className={`${baseClass} ${className}`.trim()} {...props} />;
}
