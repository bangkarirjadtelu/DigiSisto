import type { ButtonHTMLAttributes } from 'react';
import { btn, ghost, primary } from '@/constants/appearance';

export type ButtonVariant = 'primary' | 'outline' | 'ghost' | 'unstyled';
export type ButtonSize = 'sm' | 'md';

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
};

const variantClasses: Record<ButtonVariant, string> = {
  primary,
  outline: btn,
  ghost,
  unstyled:
    'inline-flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'min-h-9 px-3 text-xs',
  md: '',
};

export function Button({
  variant = 'outline',
  size = 'md',
  loading = false,
  className = '',
  disabled,
  type = 'button',
  children,
  ...props
}: Props) {
  const classes = [
    variantClasses[variant],
    variant !== 'unstyled' ? sizeClasses[size] : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      type={type}
      {...props}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={classes}
    >
      {children}
    </button>
  );
}
