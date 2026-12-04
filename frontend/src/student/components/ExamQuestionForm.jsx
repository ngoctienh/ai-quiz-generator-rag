import {
  ChevronLeft, ChevronRight, Send, CheckCircle2, XCircle, Lightbulb, Loader2,
  Flag, Ban, ArrowRight,
} from 'lucide-react';
import { DO_KHO } from '../../utils/format';

const Q_SIZE = ['text-[0.9375rem]', 'text-lg', 'text-xl'];
const O_SIZE = ['text-[0.875rem]', 'text-base', 'text-lg'];

// Hiển thị 1 câu hỏi trắc nghiệm + nút điều hướng (dùng trong TakePracticeExam)
//  - feedback: kết quả kiểm tra ngay { la_dung, dapan_dung_id, giai_thich } (chế độ luyện tập), hoặc null
//  - checking: đang chờ server kiểm tra câu này
//  - flagged / onToggleFlag: đánh dấu xem lại
//  - struck / onToggleStrike: gạch (loại trừ) đáp án nghi sai
//  - fontLevel: 0 | 1 | 2
export default function ExamQuestionForm({
  question: q, index, total, selectedId, feedback = null, checking = false,
  flagged = false, onToggleFlag, struck = [], onToggleStrike, fontLevel = 1,
  onChoose, onPrev, onNext, onFinish,
}) {
  const locked = !!feedback || checking;
  const isLast = index === total - 1;

  const optClass = (d) => {
    const base = struck.includes(d.id) && !locked && selectedId !== d.id ? 'struck ' : '';
    if (feedback) {
      if (d.id === feedback.dapan_dung_id) return 'correct locked';
      if (d.id === selectedId) return 'wrong locked';
      return `${base}locked`;
    }
    if (checking) return `locked ${selectedId === d.id ? 'selected' : ''}`;
    return `${base}${selectedId === d.id ? 'selected' : ''}`;
  };

  return (
    <div className="q-card p-5 md:p-8 space-y-6">
      <div className="flex items-center justify-between gap-2 pt-1">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="q-num">Câu {index + 1}</span>
          <span className={`badge ${DO_KHO[q.do_kho]?.cls || 'badge-slate'}`}>{DO_KHO[q.do_kho]?.label}</span>
        </div>
        <button
          onClick={onToggleFlag}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
            flagged
              ? 'bg-amber-50 border-amber-300 text-amber-700'
              : 'bg-white border-slate-200 text-slate-500 hover:border-amber-300 hover:text-amber-700'
          }`}
          title="Đánh dấu để xem lại (phím F)"
        >
          <Flag className={`w-3.5 h-3.5 ${flagged ? 'fill-amber-400' : ''}`} />
          {flagged ? 'Đã đánh dấu' : 'Đánh dấu'}
        </button>
      </div>

      <div className="q-text">
        <p className={`${Q_SIZE[fontLevel]} font-bold leading-relaxed text-slate-900 whitespace-pre-line`}>{q.nd}</p>
      </div>

      <div className="space-y-3.5">
        {q.dapan.map((d) => (
          <div
            key={d.id}
            onClick={() => !locked && onChoose(d.id)}
            className={`group opt ${optClass(d)}`}
          >
            <div className="opt-key flex items-center justify-center shrink-0">{d.ky_tu}</div>
            <span className={`opt-text flex-1 ${O_SIZE[fontLevel]} ${selectedId === d.id ? 'text-indigo-900 font-semibold' : 'text-slate-700'}`}>
              {d.ndda}
            </span>
            {checking && selectedId === d.id && <Loader2 className="w-4 h-4 animate-spin text-indigo-500" />}
            {feedback && d.id === feedback.dapan_dung_id && (
              <span className="inline-flex items-center gap-1 text-[0.8125rem] font-bold text-emerald-700">
                <CheckCircle2 className="w-4 h-4" /> Đáp án đúng
              </span>
            )}
            {feedback && d.id === selectedId && d.id !== feedback.dapan_dung_id && (
              <span className="inline-flex items-center gap-1 text-[0.8125rem] font-bold text-rose-700">
                <XCircle className="w-4 h-4" /> Bạn chọn
              </span>
            )}
            {!locked && selectedId !== d.id && (
              <button
                type="button"
                className="strike-btn"
                title={struck.includes(d.id) ? 'Bỏ gạch đáp án' : 'Gạch đáp án này (loại trừ)'}
                onClick={(e) => { e.stopPropagation(); onToggleStrike?.(d.id); }}
              >
                <Ban className="w-4 h-4" />
              </button>
            )}
          </div>
        ))}
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-2xl border text-sm space-y-2 slide-in ${
            feedback.la_dung ? 'bg-emerald-50 border-emerald-200' : 'bg-rose-50 border-rose-200 shake'
          }`}
        >
          <div className={`flex items-center gap-1.5 font-bold ${feedback.la_dung ? 'text-emerald-800' : 'text-rose-800'}`}>
            {feedback.la_dung
              ? <><CheckCircle2 className="w-4 h-4" /> Chính xác!</>
              : <><XCircle className="w-4 h-4" /> Chưa đúng — đáp án đúng đã được đánh dấu.</>}
          </div>
          {feedback.giai_thich && (
            <p className="text-slate-700 leading-relaxed flex gap-2">
              <Lightbulb className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
              <span><b className="text-indigo-700">Giải thích: </b>{feedback.giai_thich}</span>
            </p>
          )}
        </div>
      )}

      <div className="q-nav flex items-center justify-between pt-4 border-t border-slate-100">
        <button onClick={onPrev} disabled={index === 0} className="btn-secondary text-xs disabled:opacity-40 disabled:cursor-not-allowed">
          <ChevronLeft className="w-4 h-4" /> <span className="hidden sm:inline">Câu trước</span>
        </button>
        <span className="text-xs font-semibold text-slate-400 tabular-nums">{index + 1} / {total}</span>
        {isLast ? (
          <button onClick={onFinish} className="btn-primary text-xs">
            Hoàn thành <Send className="w-3.5 h-3.5" />
          </button>
        ) : (
          <button
            onClick={onNext}
            className={`${feedback || selectedId !== undefined ? 'btn-primary' : 'btn-secondary'} text-xs`}
          >
            <span className="hidden sm:inline">Câu sau</span>
            <span className="sm:hidden">Tiếp</span>
            {feedback || selectedId !== undefined ? <ArrowRight className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </button>
        )}
      </div>
    </div>
  );
}
