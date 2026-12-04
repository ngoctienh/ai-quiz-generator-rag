import { useEffect } from 'react';
import Icon from './Icon.jsx';

/** Khung modal có nền mờ. Nhấn Esc để đóng. */
export default function Modal({ onClose, maxWidth = 'max-w-md', className = '', children }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-bg">
      <div
        role="dialog"
        aria-modal="true"
        className={`bg-white rounded-2xl w-full ${maxWidth} shadow-2xl border border-slate-200 overflow-hidden ${className}`}
      >
        {children}
      </div>
    </div>
  );
}

export function ModalHeader({ title, icon, onClose, tinted = false }) {
  return (
    <div className={`flex items-center justify-between px-5 py-4 border-b border-slate-100 ${tinted ? 'bg-slate-50' : ''}`}>
      <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
        {icon && <Icon name={icon} className="w-4 h-4 text-indigo-600" />}
        {title}
      </h3>
      <button type="button" onClick={onClose} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100" aria-label="Đóng">
        <Icon name="x" className="w-4 h-4" />
      </button>
    </div>
  );
}
