import type { ComponentPropsWithRef } from 'react';
import { Icon } from '@/components/ui/Icon';
import { Input } from '@/components/ui/Input';

type SearchInputProps = Omit<ComponentPropsWithRef<'input'>, 'type'> & {
  wrapperClassName?: string;
};

export function SearchInput({
  wrapperClassName = '',
  className = '',
  ...props
}: SearchInputProps) {
  return (
    <div className={`ds-search-wrap ${wrapperClassName}`.trim()}>
      <Icon
        name="search"
        className="pointer-events-none absolute left-3 top-1/2 h-3.5! w-3.5! -translate-y-1/2 text-text-secondary"
      />
      <Input className={`w-full pl-10 pr-3 ${className}`.trim()} {...props} />
    </div>
  );
}
