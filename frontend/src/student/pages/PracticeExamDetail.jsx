import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Loader2, Play } from 'lucide-react';
import { practiceExamService } from '../../services/practiceExamService';
import { DO_KHO, lamBaiUrl } from '../../utils/format';

// Chi tiết 1 nội dung ôn tập: xem toàn bộ câu hỏi (không có đáp án đúng) rồi bắt đầu làm bài
// Đường dẫn: /on-tap/:loai/:id   (loai = baitap | chuong | chude | dethi)
export default function PracticeExamDetail() {
  const { loai, id } = useParams();
  const { state } = useLocation();
  const navigate = useNavigate();
  const [questions, setQuestions] = useState(null);
  const [title, setTitle] = useState(state?.title || '');
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setQuestions(null);
    setError('');
    practiceExamService
      .preview(loai, id)
      .then((r) => !cancelled && setQuestions(r))
      .catch((e) => !cancelled && setError(e.message));
    // Lấy tiêu đề từ server để vẫn đúng khi tải lại trang / mở thẳng URL
    practiceExamService
      .meta(loai, id)
      .then((m) => !cancelled && setTitle(m.title))
      .catch(() => {});
    return () => { cancelled = true; };
  }, [loai, id]);

  return (
    <>
      <Link to="/on-tap" className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-indigo-600">
        <ArrowLeft className="w-4 h-4" /> Quay lại chọn nội dung
      </Link>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold">{title || 'Chi tiết nội dung ôn tập'}</h1>
          <p className="text-xs text-slate-500 mt-1">
            {questions ? `${questions.length} câu hỏi` : 'Đang tải...'}
          </p>
        </div>
        <button
          onClick={() => navigate(lamBaiUrl(loai, id))}
          disabled={!questions?.length}
          className="btn-primary disabled:opacity-40"
        >
          <Play className="w-4 h-4 fill-current" /> Làm bài
        </button>
      </div>

      {error && <p className="text-sm text-rose-600">{error}</p>}
      {!questions && !error && (
        <div className="flex justify-center py-12 text-slate-400"><Loader2 className="w-5 h-5 animate-spin" /></div>
      )}
      {questions?.length === 0 && (
        <div className="card p-10 text-center text-xs text-slate-400">Chưa có câu hỏi nào.</div>
      )}

      <div className="space-y-3">
        {questions?.map((q, i) => (
          <div key={q.id} className="card p-4 space-y-2.5">
            <div className="flex items-start justify-between gap-3">
              <p className="text-[0.9375rem] font-semibold leading-relaxed">
                <span className="text-indigo-600">Câu {i + 1}.</span> {q.nd}
              </p>
              <span className={`badge shrink-0 ${DO_KHO[q.do_kho]?.cls || 'badge-slate'}`}>
                {DO_KHO[q.do_kho]?.label || '—'}
              </span>
            </div>
            <ul className="grid sm:grid-cols-2 gap-1.5">
              {q.dapan.map((d) => (
                <li key={d.ky_tu} className="text-xs text-slate-600 flex gap-2">
                  <span className="font-bold text-slate-400">{d.ky_tu}.</span>
                  <span>{d.ndda}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </>
  );
}
