import { useEffect, useEffectEvent } from 'react';

interface ToastProps {
  message: string;
  onClose: () => void;
}

const TOAST_DURATION_MS = 3000;

export function Toast({ message, onClose }: ToastProps) {
  const dismiss = useEffectEvent(onClose);
  useEffect(() => {
    const timer = setTimeout(dismiss, TOAST_DURATION_MS);
    return () => clearTimeout(timer);
  }, [message]);

  return (
    <div className="toast" role="status">
      {message}
    </div>
  );
}
