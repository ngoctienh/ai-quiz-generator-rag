import { useEffect, useState } from 'react';
import Icon from '../ui/Icon.jsx';

const COLORS = {
  success: 'bg-emerald-600',
  error: 'bg-rose-600',
  info: 'bg-indigo-600',
  warning: 'bg-amber-600',
};
const ICONS = {
  success: 'check-circle-2',
  error: 'alert-circle',
  info: 'info',
  warning: 'alert-triangle',
};

function ToastItem({ toast, onDone }) {
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setShown(true)); // fade-in
    const hide = setTimeout(() => setShown(false), 3500);      // fade-out
    const remove = setTimeout(() => onDone(toast.id), 3800);   // gỡ khỏi DOM
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(hide);
      clearTimeout(remove);
    };
  }, [toast.id, onDone]);

  return (
    <div
      className={`pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-xl text-white text-xs font-semibold shadow-lg ${COLORS[toast.type]} transition-all duration-300 ${
        shown ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2.5'
      }`}
    >
      <Icon name={ICONS[toast.type]} className="w-4 h-4 shrink-0" />
      <span>{toast.message}</span>
    </div>
  );
}

export default function Toaster({ toasts, onDone }) {
  return (
    <div className="fixed bottom-6 left-6 z-[90] flex flex-col gap-2 pointer-events-none">
      {toasts.map((t) => (
        <ToastItem key={t.id} toast={t} onDone={onDone} />
      ))}
    </div>
  );
}
