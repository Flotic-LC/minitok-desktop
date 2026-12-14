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
          'inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium transition-all duration-200',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2',
          'disabled:pointer-events-none disabled:opacity-50',
          {
            'bg-bg-elevated text-text-primary border border-separator hover:bg-accent/10':
              variant === 'default',
            'bg-accent text-white border border-accent hover:opacity-90':
              variant === 'primary',
            'bg-transparent text-text-primary border border-transparent hover:bg-bg-elevated':
              variant === 'ghost',
            'bg-red-600 text-white border border-red-600 hover:opacity-90':
              variant === 'destructive',
          },
          {
            'h-7 px-3 text-xs rounded-sm': size === 'sm',
            'h-9 px-4 text-sm rounded-md': size === 'md',
            'h-11 px-6 text-base rounded-lg': size === 'lg',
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
