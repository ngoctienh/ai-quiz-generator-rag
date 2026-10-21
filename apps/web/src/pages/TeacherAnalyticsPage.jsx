import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpenCheck,
  Bot,
  GraduationCap,
  MessageSquareMore,
  SlidersHorizontal,
  TrendingUp,
  X
} from 'lucide-react';
import { api } from '../services/api.js';
import '../styles/teacher-pages.css';

export default function TeacherAnalyticsPage() {
  const [data, setData] = useState(null);
  const [subjectId, setSubjectId] = useState('');
  const [classId, setClassId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  async function load(event) {
    event?.preventDefault();
    if (from && to && from > to) {
      setError('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const params = new URLSearchParams();
      for (const [k, v] of Object.entries({ subjectId, classId, from, to })) {
        if (v) params.set(k, v);
      }
      const res = await api(`/manage/analytics?${params}`);
      setData(res.analytics);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [subjectId, classId]);

  const stats = data?.overview || {};
  const top = Math.max(1, ...(data?.trend || []).map((d) => Number(d.attempts)));

  return (
    <section className="teacher-page">
      <header className="teacher-heading">
        <div>
          <span className="teacher-kicker">BÁO CÁO GIẢNG DẠY & PHÂN TÍCH TRỢ LÝ AI</span>
          <h1>Thống kê học tập và truy vấn AI</h1>
          <p>
            Tổng hợp theo môn học, lớp và khoảng thời gian các chủ đề sinh viên hay làm sai và nội dung sinh viên thường
            xuyên hỏi Trợ lý AI.
          </p>
        </div>
      </header>

      {error && (
        <div className="teacher-error">
          <span>{error}</span>
          <button onClick={() => setError('')}>
            <X size={14} />
          </button>
        </div>
      )}

      <form className="result-filters analytics-filters" onSubmit={load}>
        <div className="filters-title">
          <SlidersHorizontal size={15} />
          <b>Bộ lọc báo cáo thống kê (Môn học · Lớp · Khoảng thời gian)</b>
        </div>
        <label>
          Môn học
          <select
            value={subjectId}
            onChange={(e) => {
              setSubjectId(e.target.value);
              setClassId('');
            }}
          >
            <option value="">Tất cả môn được phân công</option>
            {(data?.subjects || []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Lớp học
          <select value={classId} onChange={(e) => setClassId(e.target.value)}>
            <option value="">Tất cả lớp</option>
            {(data?.classes || []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Từ ngày
          <input type="date" max={to || undefined} value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>
          Đến ngày
          <input type="date" min={from || undefined} value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <div className="filter-actions-inline">
          <button className="teacher-primary" disabled={loading}>
            {loading ? 'Đang tổng hợp…' : 'Cập nhật báo cáo'}
          </button>
          {(subjectId || classId || from || to) && (
            <button
              type="button"
              className="teacher-secondary"
              onClick={() => {
                setSubjectId('');
                setClassId('');
                setFrom('');
                setTo('');
              }}
            >
              Đặt lại
            </button>
          )}
        </div>
      </form>

      <div className="analytics-cards">
        <Stat
          icon={GraduationCap}
          label="Sinh viên trong lớp"
          value={stats.students}
          sub={`${stats.classes ?? 0} lớp · ${stats.subjects ?? 0} môn`}
        />
        <Stat
          icon={BookOpenCheck}
          label="Ngân hàng câu hỏi"
          value={stats.questions}
          sub={`${stats.contents ?? 0} nội dung ôn tập`}
        />
        <Stat
          icon={Activity}
          label="Lượt làm bài ôn tập"
          value={stats.attempts}
          sub={`Điểm TB: ${stats.average_score ?? 0}%`}
        />
        <Stat
          icon={Bot}
          label="Truy vấn Trợ lý AI"
          value={stats.ai_conversations}
          sub={`${stats.documents ?? 0} tài liệu RAG`}
        />
      </div>

      <div className="analytics-grid">
        <article className="analytics-panel">
          <div className="analytics-panel-head">
            <div>
              <span className="teacher-kicker">BÁO CÁO THEO CHỦ ĐỀ</span>
              <h2>Chủ đề sinh viên hay làm sai nhất</h2>
            </div>
            <AlertTriangle size={18} />
          </div>
          <div className="insight-list">
            {(data?.topicErrors || []).map((row, i) => (
              <div className="insight-row topic-error-row" key={`${row.topic_id}-${i}`}>
                <span className="insight-rank">{String(i + 1).padStart(2, '0')}</span>
                <div>
                  <b>{row.topic_name}</b>
                  <small>
                    {row.subject_name} · Sai {row.wrong_count}/{row.total_answers} câu trả lời
                  </small>
                  <div className="error-rate-bar">
                    <span style={{ width: `${Math.min(100, Number(row.error_rate))}%` }} />
                  </div>
                </div>
                <strong className="danger-rate">
                  {row.error_rate}%<small> sai</small>
                </strong>
              </div>
            ))}
            {!data?.topicErrors?.length && (
              <div className="chart-empty">Chưa có dữ liệu trả lời sai theo chủ đề trong phạm vi lọc.</div>
            )}
          </div>
        </article>

        <article className="analytics-panel">
          <div className="analytics-panel-head">
            <div>
              <span className="teacher-kicker">PHÂN TÍCH TRỢ LÝ AI (RAG)</span>
              <h2>Chủ đề sinh viên hay hỏi AI nhất</h2>
            </div>
            <Bot size={18} />
          </div>
          <div className="insight-list">
            {(data?.topicQueries || []).map((row, i) => (
              <div className="insight-row" key={`${row.topic_id}-${i}`}>
                <span className="insight-rank">{String(i + 1).padStart(2, '0')}</span>
                <div>
                  <b>{row.topic_name}</b>
                  <small>
                    {row.subject_name} · Phản hồi TB: {row.avg_latency_ms || 1400} ms
                  </small>
                </div>
                <strong>
                  {row.ask_count}
                  <small> lượt hỏi</small>
                </strong>
              </div>
            ))}
            {!data?.topicQueries?.length && (
              <div className="chart-empty">Chưa có truy vấn AI theo chủ đề trong khoảng thời gian này.</div>
            )}
          </div>
        </article>

        <article className="analytics-panel">
          <div className="analytics-panel-head">
            <div>
              <span className="teacher-kicker">XU HƯỚNG HOẠT ĐỘNG</span>
              <h2>Hoạt động làm bài & Điểm trung bình theo ngày</h2>
            </div>
            <TrendingUp size={18} />
          </div>
          <div className="trend-chart">
            {(data?.trend || []).map((day) => (
              <div
                className="trend-column"
                key={day.day}
                title={`${day.attempts} lượt làm bài · Điểm TB: ${day.average_score ?? 0}%`}
              >
                <b className="trend-val">{day.attempts}</b>
                <span style={{ height: `${Math.max(10, (Number(day.attempts) / top) * 100)}%` }} />
                <small>
                  {new Date(day.day).toLocaleDateString('vi-VN', { day: 'numeric', month: 'numeric' })}
                </small>
              </div>
            ))}
            {!data?.trend?.length && (
              <div className="chart-empty">Chưa có lượt làm bài trong giai đoạn này.</div>
            )}
          </div>
        </article>

        <article className="analytics-panel">
          <div className="analytics-panel-head">
            <div>
              <span className="teacher-kicker">CHI TIẾT CÂU HỎI CẦN LƯU Ý</span>
              <h2>Câu hỏi trắc nghiệm sinh viên thường sai</h2>
            </div>
          </div>
          <div className="insight-list">
            {(data?.frequentErrors || []).map((row, i) => (
              <div className="insight-row" key={row.id}>
                <span className="insight-rank">{String(i + 1).padStart(2, '0')}</span>
                <div>
                  <b title={row.question}>{row.question}</b>
                  <small>
                    {row.subject_name} · {row.topic_name}
                  </small>
                </div>
                <strong>
                  {row.wrong_count}/{row.total_count}
                  <small> lượt sai ({row.error_rate}%)</small>
                </strong>
              </div>
            ))}
            {!data?.frequentErrors?.length && (
              <div className="chart-empty">Chưa đủ dữ liệu để tổng hợp câu hỏi hay sai.</div>
            )}
          </div>
        </article>

        <article className="analytics-panel popular-questions">
          <div className="analytics-panel-head">
            <div>
              <span className="teacher-kicker">NHẬT KÝ HỎI ĐÁP SINH VIÊN VỚI TRỢ LÝ AI</span>
              <h2>Các câu hỏi sinh viên thường gửi cho Trợ lý AI</h2>
            </div>
            <MessageSquareMore size={18} />
          </div>
          <div className="insight-list">
            {(data?.popularQueries || []).map((row, i) => (
              <div className="insight-row" key={`${row.subject_id}-${i}`}>
                <span className="insight-rank">{String(i + 1).padStart(2, '0')}</span>
                <div>
                  <b>{row.question}</b>
                  <small>
                    {row.subject_name} · Chủ đề: {row.topic_name} · Ý định:{' '}
                    <span className="intent-tag">{intentLabel(row.intent)}</span>
                  </small>
                </div>
                <strong>
                  {row.ask_count}
                  <small> lượt hỏi</small>
                </strong>
              </div>
            ))}
            {!data?.popularQueries?.length && (
              <div className="chart-empty">Chưa có câu hỏi AI trong phạm vi môn học.</div>
            )}
          </div>
        </article>
      </div>
    </section>
  );
}

function Stat({ icon: Icon, label, value, sub }) {
  return (
    <article className="analytics-stat">
      <div>
        <Icon size={17} />
      </div>
      <span>{label}</span>
      <b>{value ?? '—'}</b>
      {sub && <small className="analytics-stat-sub">{sub}</small>}
    </article>
  );
}

function intentLabel(intent) {
  return (
    {
      KIEN_THUC: 'Tra cứu kiến thức RAG',
      GIAI_THICH_DAP_AN: 'Giải thích đáp án',
      SINH_CAU_HOI: 'Sinh câu hỏi luyện tập',
      KET_QUA_HOC_TAP: 'Tra cứu kết quả học tập',
      KE_HOACH_ON_TAP: 'Lập kế hoạch ôn tập'
    }[intent] || intent
  );
}
