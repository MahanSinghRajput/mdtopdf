import { Spinner } from './ui';

export function LoadingState({ message = 'Loading…' }: { message?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-10 text-ink-muted">
      <Spinner className="w-5 h-5" />
      <p className="text-sm">{message}</p>
    </div>
  );
}

export function EmptyState({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-1.5 py-10 px-4 text-center">
      <p className="text-sm font-medium text-ink-secondary">{title}</p>
      {description && (
        <p className="text-xs text-ink-muted max-w-[260px]">{description}</p>
      )}
    </div>
  );
}

export function ErrorState({
  title,
  detail,
  onRetry,
}: {
  title: string;
  detail?: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-2 py-8 px-4 text-center">
      <div className="w-8 h-8 rounded-full bg-danger-bg flex items-center justify-center">
        <span className="text-danger text-base leading-none font-semibold">!</span>
      </div>
      <p className="text-sm font-medium text-ink-primary">{title}</p>
      {detail && <p className="text-xs text-ink-muted max-w-[260px]">{detail}</p>}
      {onRetry && (
        <button
          onClick={onRetry}
          className="text-xs text-accent hover:underline mt-1"
        >
          Try again
        </button>
      )}
    </div>
  );
}
