export default function ProgressBar({ percent, className = '' }) {
  return (
    <div className={`progress-track ${className}`}>
      <div className="progress-fill" style={{ width: `${percent}%` }} />
    </div>
  );
}
