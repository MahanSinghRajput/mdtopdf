/**
 * Small inline warning banners — not modals, not toasts.
 * Used for non-fatal but important notices like truncated trees
 * or rate limit warnings.
 */

interface BannerProps {
  type: 'warning' | 'info';
  message: string;
  detail?: string;
}

export function Banner({ type, message, detail }: BannerProps) {
  const styles = {
    warning: 'bg-warning-bg border-warning/30 text-warning',
    info: 'bg-accent-subtle border-accent/30 text-accent',
  };

  return (
    <div className={`mx-3 my-2 px-2.5 py-2 rounded border text-xs ${styles[type]}`}>
      <p className="font-medium">{message}</p>
      {detail && <p className="mt-0.5 opacity-80">{detail}</p>}
    </div>
  );
}
