import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from '../../lib/utils';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'primary' | 'ghost' | 'destructive';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'default', size = 'md', loading = false, type = 'button', disabled, children, ...props }, ref) => {
    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        className={cn(
          'inline-flex items-center justify-center gap-1.5 whitespace-nowrap font-medium select-none',
          'transition-[background-color,border-color,opacity,transform] duration-150 ease-[cubic-bezier(0.25,0.1,0.25,1)]',
          'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[rgba(0,122,255,0.45)]',
          'disabled:pointer-events-none disabled:opacity-40 active:scale-[0.98]',
          {
            /* Secondary: soft fill, no hard border — Apple implicit chrome */
            'bg-bg-elev-1 text-text-primary border border-transparent hover:bg-bg-elev-2':
              variant === 'default',
            'bg-accent text-white border border-transparent hover:opacity-90':
              variant === 'primary',
            'bg-transparent text-text-secondary border border-transparent hover:bg-bg-elev-1 hover:text-text-primary':
              variant === 'ghost',
            'bg-red-500 text-white border border-transparent hover:opacity-90':
              variant === 'destructive',
          },
          {
            /* Uniform rhythm: 28 / 32 / 36 — never mixed mid-screen */
            'h-7 px-2.5 text-xs rounded-sm': size === 'sm',
            'h-8 px-3.5 text-sm rounded-sm': size === 'md',
            'h-9 px-4 text-sm rounded-md': size === 'lg',
          },
          className,
        )}
        {...props}
      >
        {loading && (
          <span
            className="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent"
            aria-hidden="true"
          />
        )}
        {children}
      </button>
    );
  },
);

Button.displayName = 'Button';

export { Button };
