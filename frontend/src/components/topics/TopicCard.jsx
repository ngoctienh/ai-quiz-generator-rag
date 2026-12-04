import Badge from '../ui/Badge.jsx';

/** Thẻ chuyên đề dùng chung cho sinh viên (Xem/Làm bài) và giảng viên (Sửa/Xóa). Phần chân thẻ truyền qua children. */
export default function TopicCard({ topic, hover = false, children }) {
  return (
    <div className={`card ${hover ? 'card-hover' : ''} p-5 space-y-3 flex flex-col justify-between`}>
      <div className="space-y-2">
        <div className="flex justify-between">
          <Badge tone="indigo">{topic.dur}</Badge>
          <span className="text-xs text-slate-400 font-bold">{topic.count} câu</span>
        </div>
        <h3 className="text-sm font-bold text-slate-900">{topic.title}</h3>
        <p className="text-xs text-slate-600">{topic.desc}</p>
      </div>
      {children}
    </div>
  );
}
