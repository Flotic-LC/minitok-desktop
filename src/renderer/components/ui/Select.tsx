import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  className?: string;
  title?: string;
  disabled?: boolean;
  placeholder?: string;
  'aria-label'?: string;
}

export function Select({
  value,
  onChange,
  options,
  className,
  title,
  disabled = false,
  placeholder = 'Select…',
  'aria-label': ariaLabel,
}: SelectProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);

  const selected = options.find((o) => o.value === value);

  const openMenu = useCallback(() => {
    const idx = options.findIndex((o) => o.value === value);
    setActiveIndex(idx >= 0 ? idx : 0);
    setOpen(true);
  }, [options, value]);

  const selectAt = useCallback(
    (index: number) => {
      const opt = options[index];
      if (!opt || opt.disabled) return;
      onChange(opt.value);
      setOpen(false);
    },
    [options, onChange],
  );

  const step = useCallback(
    (dir: 1 | -1) => {
      setActiveIndex((i) => {
        const n = options.length;
        if (n === 0) return 0;
        let next = i;
        for (let s = 1; s <= n; s++) {
          const idx = (((i + dir * s) % n) + n) % n;
          if (!options[idx]?.disabled) {
            next = idx;
            break;
          }
        }
        return next;
      });
    },
    [options],
  );

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const el = menuRef.current?.querySelector<HTMLElement>('[data-active="true"]');
    el?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex]);

  useEffect(() => {
    if (activeIndex > options.length - 1) {
      setActiveIndex(Math.max(0, options.length - 1));
    }
  }, [options.length, activeIndex]);

  const onTriggerKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!open) {
        openMenu();
        return;
      }
      if (e.key === 'ArrowDown') step(1);
      else if (e.key === 'ArrowUp') step(-1);
      else selectAt(activeIndex);
      return;
    }
    if (!open) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveIndex(options.findIndex((o) => !o.disabled));
    } else if (e.key === 'End') {
      e.preventDefault();
      for (let i = options.length - 1; i >= 0; i--) {
        if (!options[i].disabled) {
          setActiveIndex(i);
          break;
        }
      }
    } else if (e.key === 'Tab') {
      setOpen(false);
    }
  };

  return (
    <div ref={rootRef} className={cn('mt-select', className)} title={title}>
      <button
        type="button"
        className="mt-select-trigger"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={onTriggerKeyDown}
      >
        <span className={cn('mt-select-value', !selected && 'mt-select-placeholder')}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown size={12} className={cn('mt-select-chevron', open && 'open')} aria-hidden />
      </button>
      {open && (
        <ul ref={menuRef} className="mt-select-menu" role="listbox" aria-label={ariaLabel}>
          {options.map((opt, i) => (
            <li
              key={opt.value === '' ? '__empty__' : opt.value}
              role="option"
              aria-selected={opt.value === value}
              aria-disabled={opt.disabled}
              data-active={i === activeIndex}
              className={cn(
                'mt-select-option',
                i === activeIndex && 'active',
                opt.value === value && 'selected',
                opt.disabled && 'disabled',
              )}
              onPointerEnter={() => {
                if (!opt.disabled) setActiveIndex(i);
              }}
              onClick={() => selectAt(i)}
            >
              <span className="mt-select-option-label">{opt.label}</span>
              {opt.value === value && <Check size={12} className="mt-select-check" aria-hidden />}
            </li>
          ))}
          {options.length === 0 && <li className="mt-select-option disabled">No options</li>}
        </ul>
      )}
    </div>
  );
}
