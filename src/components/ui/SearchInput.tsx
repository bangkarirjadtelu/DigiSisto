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
    <div className={`relative ${wrapperClassName}`.trim()}>
      <Icon
        name="search"
        className="pointer-events-none absolute left-3 top-3 text-text-secondary"
      />
      <Input className={`pl-10 pr-3 ${className}`.trim()} {...props} />
    </div>
  );
}
