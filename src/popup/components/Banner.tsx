/**
 * Small inline status banners — not modals, not toasts.
 * Used for non-fatal notices like truncated trees, export results, and errors.
 */

interface BannerProps {
  type: 'warning' | 'info' | 'success' | 'error';
  message: string;
  detail?: string;
  onDismiss?: () => void;
}

export function Banner({ type, message, detail, onDismiss }: BannerProps) {
  const styles = {
    warning: 'bg-warning-bg border-warning/30 text-warning',
    info: 'bg-accent-subtle border-accent/30 text-accent',
    success: 'bg-success-bg border-success/30 text-success',
    error: 'bg-danger-bg border-danger/30 text-danger',
  };

  return (
    <div
      role={type === 'error' ? 'alert' : 'status'}
      className={`mx-3 my-2 px-2.5 py-2 rounded border text-xs flex items-start justify-between gap-2 ${styles[type]}`}
    >
      <div className="min-w-0 flex-1">
        <p className="font-medium break-words">{message}</p>
        {detail && <p className="mt-0.5 opacity-85 break-words">{detail}</p>}
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="text-current opacity-70 hover:opacity-100 text-xs flex-shrink-0 leading-none px-1 py-0.5"
          aria-label="Dismiss"
        >
          ✕
        </button>
      )}
    </div>
  );
}
