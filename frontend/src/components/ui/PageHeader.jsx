/** Tiêu đề màn hình (h1 + mô tả) và nút hành động tùy chọn bên phải. */
export default function PageHeader({ title, subtitle, action }) {
  const heading = (
    <div>
      <h1 className="text-lg font-bold text-slate-900">{title}</h1>
      {subtitle && <p className="text-xs text-slate-500 mt-1">{subtitle}</p>}
    </div>
  );
  if (!action) return heading;
  return (
    <div className="flex items-center justify-between">
      {heading}
      {action}
    </div>
  );
}
