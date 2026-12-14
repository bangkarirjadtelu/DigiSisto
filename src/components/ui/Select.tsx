import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@/components/ui/Icon';

export type SelectOption = string | { value: string; label: string };

interface MenuPosition {
  top?: number;
  bottom?: number;
  left: number;
  minWidth: number;
  maxWidth: number;
}

export function Select({
  value,
  onChange,
  options,
  label,
  id,
  icon,
  disabled = false,
  className = '',
  selectClassName = '',
}: {
  value: string;
  onChange: (value: string) => void;
  options: ReadonlyArray<SelectOption>;
  label: string;
  id?: string;
  icon?: string;
  disabled?: boolean;
  className?: string;
  selectClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [menuPos, setMenuPos] = useState<MenuPosition | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const listboxId = useId();

  const normalizedOptions = options.map((option) =>
    typeof option === 'string' ? { value: option, label: option } : option,
  );

  const selectedIndex = normalizedOptions.findIndex((opt) => opt.value === value);
  const selectedOption =
    selectedIndex >= 0 ? normalizedOptions[selectedIndex] : normalizedOptions[0];

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < 220 && rect.top > spaceBelow;
    const minWidth = Math.min(rect.width, window.innerWidth - 24);
    const maxWidth = Math.max(minWidth, Math.min(340, window.innerWidth - 24));
    const clampedLeft = Math.max(
      12,
      Math.min(rect.left, window.innerWidth - minWidth - 12),
    );

    setMenuPos({
      top: openUpward ? undefined : rect.bottom + 4,
      bottom: openUpward ? window.innerHeight - rect.top + 4 : undefined,
      left: clampedLeft,
      minWidth,
      maxWidth,
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleScrollOrResize = () => {
      updatePosition();
    };

    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    const optEl = menuRef.current?.children[activeIndex] as HTMLElement | undefined;
    optEl?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex]);

  const toggleOpen = () => {
    if (disabled) return;
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
      }
      return next;
    });
  };

  const selectByIndex = (idx: number) => {
    const item = normalizedOptions[idx];
    if (!item) return;
    onChange(item.value);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleTriggerKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
      } else {
        setActiveIndex((prev) =>
          Math.min(normalizedOptions.length - 1, Math.max(0, prev + 1)),
        );
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
      } else {
        setActiveIndex((prev) => Math.max(0, prev - 1));
      }
    } else if (e.key === 'Enter' || e.key === ' ') {
      if (open && activeIndex >= 0) {
        e.preventDefault();
        selectByIndex(activeIndex);
      }
    }
  };

  return (
    <div className={`ds-select-wrap ${className}`.trim()}>
      {icon && (
        <Icon
          name={icon}
          className="pointer-events-none absolute left-3 h-3.5! w-3.5! text-primary"
        />
      )}
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        disabled={disabled}
        onClick={toggleOpen}
        onKeyDown={handleTriggerKeyDown}
        className={`ds-select ui-select ${icon ? 'ds-select--with-icon' : ''} ${selectClassName}`.trim()}
      >
        <span className="min-w-0 truncate">{selectedOption?.label ?? ''}</span>
      </button>
      <Icon
        name="down"
        className={`pointer-events-none absolute right-2.5 h-3.5! w-3.5! transition-transform duration-150 ${
          open ? 'rotate-180 text-primary' : 'text-text-secondary'
        }`}
      />

      {open &&
        menuPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <ul
            ref={menuRef}
            id={listboxId}
            role="listbox"
            aria-label={label}
            className="ds-select-menu"
            style={{
              top: menuPos.top,
              bottom: menuPos.bottom,
              left: menuPos.left,
              minWidth: menuPos.minWidth,
              maxWidth: menuPos.maxWidth,
            }}
          >
            {normalizedOptions.map((item, idx) => {
              const isSelected = item.value === value;
              const isHighlighted = idx === activeIndex;
              return (
                <li
                  key={item.value}
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    selectByIndex(idx);
                  }}
                  className={`ds-select-option ${
                    isSelected
                      ? 'ds-select-option--selected'
                      : isHighlighted
                        ? 'ds-select-option--highlighted'
                        : ''
                  }`.trim()}
                >
                  <span className="min-w-0 break-words">{item.label}</span>
                  {isSelected && (
                    <Icon name="check" className="h-3.5! w-3.5! shrink-0 text-primary" />
                  )}
                </li>
              );
            })}
          </ul>,
          document.body,
        )}
    </div>
  );
}
