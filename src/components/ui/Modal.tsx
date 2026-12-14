import { useEffect, useId, useRef, type ReactNode } from 'react';
import { IconButton } from '@/components/ui/IconButton';
import { card } from '@/constants/appearance';

const FOCUSABLE_SELECTOR =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"]):not([disabled])';

export function Modal({
  title,
  children,
  onClose,
  wide = false,
  className = '',
}: {
  title: string;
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4">
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`${card} max-h-[90vh] w-full overflow-auto p-5 outline-none ${
          wide ? 'max-w-6xl' : 'max-w-2xl'
        } ${className}`.trim()}
      >
        <div className="mb-4 flex items-center justify-between gap-4 border-b border-border pb-3">
          <h2 id={titleId} className="text-base font-semibold">
            {title}
          </h2>
          <IconButton icon="close" size="sm" label="Tutup dialog" onClick={onClose} />
        </div>
        {children}
      </div>
    </div>
  );
}
