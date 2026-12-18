import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';

const FOCUSABLE_SELECTOR =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"]):not([disabled])';

export function Modal({
  title,
  headerIcon,
  children,
  onClose,
  wide = false,
  className = '',
}: {
  title: string;
  headerIcon?: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const titleId = useId();

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const el = ref.current;
    el?.focus();

    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current();
        return;
      }

      if (e.key === 'Tab' && el) {
        const nodes = el.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        if (!first || !last) return;

        if (
          e.shiftKey &&
          (document.activeElement === first || document.activeElement === el)
        ) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handler);
    return () => {
      document.removeEventListener('keydown', handler);
      prev?.focus?.();
    };
  }, []);

  return (
    <div className="ds-modal-backdrop">
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`ds-modal-panel ${wide ? 'max-w-6xl' : 'max-w-2xl'} ${className}`.trim()}
      >
        <div className="ds-modal-header">
          <div className="flex min-w-0 items-center gap-3">
            {headerIcon && (
              <>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-on-primary shadow-xs">
                  <Icon name={headerIcon} className="h-4! w-4!" />
                </span>
                <span className="h-5 w-px shrink-0 bg-border" aria-hidden="true" />
              </>
            )}
            <h2 id={titleId} className="truncate text-base font-semibold text-text-primary">
              {title}
            </h2>
          </div>
          <IconButton
            icon="close"
            size="sm"
            variant="outline"
            label="Tutup dialog"
            onClick={onClose}
            className="shrink-0"
          />
        </div>
        {children}
      </div>
    </div>
  );
}
