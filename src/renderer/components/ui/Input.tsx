import { forwardRef, type InputHTMLAttributes } from 'react';
import { cn } from '../../lib/utils';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {}

const Input = forwardRef<HTMLInputElement, InputProps>(({ className, ...props }, ref) => {
  return (
    <input
      ref={ref}
      className={cn(
        /* Match --ctl-h: 32px so inputs align with buttons/selects on the same row */
        'flex h-8 w-full rounded-sm border border-separator bg-bg-surface px-3 text-sm text-text-primary',
        'transition-[border-color,box-shadow] duration-150 ease-[cubic-bezier(0.25,0.1,0.25,1)]',
        'placeholder:text-text-tertiary',
        'focus-visible:outline-none focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/25',
        'aria-invalid:border-red-500 aria-invalid:focus-visible:ring-red-500/30',
        'disabled:cursor-not-allowed disabled:opacity-40',
        className,
      )}
      {...props}
    />
  );
});

Input.displayName = 'Input';

export { Input };
