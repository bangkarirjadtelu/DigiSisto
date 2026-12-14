import type { HTMLAttributes } from 'react';
import { card } from '@/constants/appearance';
export function Card({ className = '', ...props }: HTMLAttributes<HTMLElement>) {
    return <section className={`${card} ${className}`} {...props}/>;
}
