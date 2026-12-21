'use client';
import { useEffect, useRef, useState } from 'react';
import { COPY_BUTTON_RESET_MS } from '@/constants/ui';

type CopyStatus = 'idle' | 'copied' | 'error';

export type CopyButtonProps = {
  /** Raw string copied to the clipboard when the button is pressed. */
  text: string;
  /** Extra classes merged onto the button element. */
  className?: string;
  /** Milliseconds before the copied/error state resets back to idle. */
  resetAfterMs?: number;
} & React.ButtonHTMLAttributes<HTMLButtonElement>;

export function CopyButton({
  text,
  className,
  resetAfterMs = COPY_BUTTON_RESET_MS,
  ...rest
}: CopyButtonProps) {
  const [status, setStatus] = useState<CopyStatus>('idle');
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current !== null) {
        clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  function scheduleReset() {
    if (resetTimerRef.current !== null) {
      clearTimeout(resetTimerRef.current);
    }
    resetTimerRef.current = setTimeout(() => {
      resetTimerRef.current = null;
      setStatus('idle');
    }, resetAfterMs);
  }

  async function onCopy() {
    if (resetTimerRef.current !== null) {
      clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }

    if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
      setStatus('error');
      scheduleReset();
      return;
    }

    try {
      await navigator.clipboard.writeText(text);
      setStatus('copied');
    } catch {
      setStatus('error');
    } finally {
      scheduleReset();
    }
  }

  const label =
    status === 'copied'
      ? 'Copied'
      : status === 'error'
        ? 'Copy failed'
        : 'Copy';

  const stateClass =
    status === 'error'
      ? 'border-red-500 text-red-600 hover:bg-red-500/10 dark:border-red-400 dark:text-red-400'
      : 'border-primary text-primary hover:bg-primary/10';

  return (
    <button
      type='button'
      onClick={onCopy}
      className={
        'text-xs rounded-sm border px-2 py-1 transition-colors ' +
        stateClass +
        ' ' +
        (className ?? '')
      }
      data-status={status}
      aria-live='polite'
      {...rest}
    >
      {label}
    </button>
  );
}
