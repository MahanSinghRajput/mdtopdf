import React from 'react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
  loading?: boolean;
}

/**
 * Base button. Variants follow the GitHub design system loosely:
 * primary = blue filled, secondary = outlined, ghost = no border.
 */
export function Button({
  variant = 'secondary',
  size = 'md',
  loading = false,
  disabled,
  children,
  className = '',
  ...props
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-1.5 font-medium rounded transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-1 disabled:opacity-50 disabled:cursor-not-allowed select-none';

  const sizes = {
    sm: 'px-2.5 py-1 text-xs h-6',
    md: 'px-3 py-1.5 text-sm h-7',
  };

  const variants = {
    primary:
      'bg-accent text-white hover:bg-accent-hover border border-accent hover:border-accent-hover',
    secondary:
      'bg-surface-1 text-ink-primary border border-border hover:bg-surface-2 hover:border-border',
    ghost:
      'bg-transparent text-ink-secondary border border-transparent hover:bg-surface-2 hover:text-ink-primary',
    danger:
      'bg-danger-bg text-danger border border-danger/30 hover:bg-red-100',
  };

  return (
    <button
      {...props}
      disabled={disabled || loading}
      className={`${base} ${sizes[size]} ${variants[variant]} ${className}`}
    >
      {loading && (
        <span className="inline-block w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin" />
      )}
      {children}
    </button>
  );
}

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  error?: string;
  label?: string;
}

export function Input({ error, label, id, className = '', ...props }: InputProps) {
  return (
    <div className="flex flex-col gap-1">
      {label && (
        <label htmlFor={id} className="text-xs font-medium text-ink-secondary">
          {label}
        </label>
      )}
      <input
        id={id}
        {...props}
        className={`
          w-full px-2.5 py-1.5 text-sm rounded border bg-white
          placeholder:text-ink-muted text-ink-primary
          focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent
          ${error ? 'border-danger' : 'border-border'}
          ${className}
        `}
      />
      {error && (
        <p className="text-xs text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function Spinner({ className = '' }: { className?: string }) {
  return (
    <span
      className={`inline-block border-2 border-current border-t-transparent rounded-full animate-spin ${className}`}
      aria-label="Loading"
    />
  );
}

export function Divider() {
  return <div className="border-t border-border-subtle my-0" />;
}
