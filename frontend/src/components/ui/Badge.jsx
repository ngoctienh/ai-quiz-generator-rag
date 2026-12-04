const TONES = {
  indigo: 'badge-indigo',
  emerald: 'badge-emerald',
  amber: 'badge-amber',
  rose: 'badge-rose',
  purple: 'badge-purple',
  slate: 'badge-slate',
};

export default function Badge({ tone = 'indigo', className = '', children }) {
  return <span className={`badge ${TONES[tone]} ${className}`}>{children}</span>;
}
