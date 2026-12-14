import type { ButtonHTMLAttributes } from 'react';
import { Button, type ButtonVariant } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';

type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
  icon: string;
  label: string;
  variant?: Exclude<ButtonVariant, 'unstyled'>;
  size?: 'sm' | 'md';
  loading?: boolean;
  iconClassName?: string;
};

export function IconButton({
  icon,
  label,
  variant = 'outline',
  size = 'md',
  className = '',
  iconClassName = '',
  ...props
}: IconButtonProps) {
  return (
    <Button
      variant={variant}
      size={size}
      aria-label={label}
      className={`${size === 'sm' ? 'min-h-7! h-7 w-7 px-0!' : 'min-h-8.5! h-8.5 w-8.5 px-0!'} ${className}`.trim()}
      {...props}
    >
      <Icon name={icon} className={iconClassName} />
    </Button>
  );
}
