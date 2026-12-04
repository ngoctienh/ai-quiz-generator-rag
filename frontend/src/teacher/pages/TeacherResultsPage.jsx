import { useEffect, useState } from 'react';
import {
  Check,
  ClipboardList,
  Clock3,
  Download,
  Eye,
  Search,
  SlidersHorizontal,
  Users,
  X
} from 'lucide-react';
import { api } from '../services/api.js';
import '../styles/teacher-pages.css';

export default function TeacherResultsPage() {
  const [subjects, setSubjects] = useState([]);
  const [classes, setClasses] = useState([]);
  const [items, setItems] = useState([]);
  const [students, setStudents] = useState([]);
  const [viewMode, setViewMode] = useState('attempts'); // 'attempts' | 'students'

  const [subjectId, setSubjectId] = useState('');
  const [classId, setClassId] = useState('');
  const [q, setQ] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    api('/manage/analytics')
      .then(({ analytics }) => {
        setSubjects(analytics.subjects || []);
        setClasses(analytics.classes || []);
      })
      .catch((e) => setError(e.message));
  }, []);

  async function load(event, overrideQuery = undefined) {
    event?.preventDefault();
    setError('');
    if (from && to && from > to) {
      setError('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.');
      return;
    }
    const activeQ = overrideQuery !== undefined ? overrideQuery : q;
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries({ subjectId, classId, q: activeQ, from, to })) {
      if (v) params.set(k, v);
    }
    setLoading(true);
    try {
      const data = await api(`/manage/results?${params}`);
      setItems(data.items || []);
      setStudents(data.students || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [subjectId, classId]);

  async function openDetail(attemptId) {
    setDetailLoading(true);
    setError('');
    try {
      const res = await api(`/manage/results/${attemptId}`);
      setDetail(res);
    } catch (e) {
      setError(e.message);
    } finally {
      setDetailLoading(false);
    }
  }

  const average = items.length
    ? items.reduce((sum, item) => sum + Number(item.score || 0), 0) / items.length
    : 0;

  function exportCsv() {
    const rows = [
      ['Mã SV', 'Họ tên sinh viên', 'Email', 'Lớp', 'Môn học', 'Chủ đề / Bài ôn tập', 'Điểm (thang 10)', 'Điểm (%)', 'Câu đúng', 'Câu sai', 'Thời gian làm (giây)', 'Thời điểm nộp'],
      ...items.map((x) => [
        x.student_code,
        x.student_name,
        x.student_email,
        x.class_name,
        x.subject_name,
        x.quiz_name,
        x.diem_10 ?? (Number(x.score || 0) / 10).toFixed(2),
        x.score,
        x.correct_count,
        x.incorrect_count,
        x.duration_seconds || 0,
        x.finished_at
      ])
    ];
    const csv =
      '\uFEFF' +
      rows
        .map((r) => r.map((v) => `"${String(v ?? '').replaceAll('"', '""')}"`).join(','))
        .join('\r\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    link.download = 'ket-qua-on-tap-sinh-vien.csv';
    link.click();
    URL.revokeObjectURL(link.href);
  }

  return (
    <section className="teacher-page">
      <header className="teacher-heading">
        <div>
          <span className="teacher-kicker">THEO DÕI TIẾN ĐỘ & KẾT QUẢ HỌC TẬP</span>
          <h1>Kết quả ôn tập của sinh viên</h1>
          <p>
            Tra cứu điểm số, số câu đúng/sai và xem chi tiết bài làm của sinh viên theo lớp, môn học và tài khoản sinh
            viên.
          </p>
        </div>
        <div className="heading-actions">
          <div className="view-mode-switch">
            <button
              type="button"
              className={viewMode === 'attempts' ? 'active' : ''}
              onClick={() => setViewMode('attempts')}
            >
              <ClipboardList size={14} /> Lượt làm bài ({items.length})
            </button>
            <button
              type="button"
              className={viewMode === 'students' ? 'active' : ''}
              onClick={() => setViewMode('students')}
            >
              <Users size={14} /> Theo sinh viên ({students.length})
            </button>
          </div>
          <button className="teacher-secondary" onClick={exportCsv} disabled={!items.length}>
            <Download size={15} /> Xuất CSV
          </button>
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

      <form className="result-filters" onSubmit={load}>
        <div className="filters-title">
          <SlidersHorizontal size={15} />
          <b>Bộ lọc kết quả sinh viên</b>
        </div>
        <label>
          Môn học
          <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
            <option value="">Tất cả môn phụ trách</option>
            {subjects.map((s) => (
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
            {classes.map((c) => (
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
        <label className="result-search">
          <Search size={14} />
          <input
            placeholder="Tên, email hoặc mã sinh viên (MSSV)..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          {q && (
            <button
              type="button"
              className="clear-search-btn"
              onClick={() => {
                setQ('');
                load(null, '');
              }}
            >
              <X size={13} />
            </button>
          )}
        </label>
        <button className="teacher-primary" disabled={loading}>
          {loading ? 'Đang tải…' : 'Áp dụng lọc'}
        </button>
      </form>

      <div className="result-summary">
        <div>
          <span>Tổng lượt làm bài</span>
          <b>{items.length}</b>
        </div>
        <div>
          <span>Điểm trung bình</span>
          <b>
            {average.toFixed(1)}
            <small>% ({(average / 10).toFixed(2)}/10)</small>
          </b>
        </div>
        <div>
          <span>Số lượt đạt (≥ 50%)</span>
          <b>
            {items.filter((x) => Number(x.score) >= 50).length}
            <small> / {items.length}</small>
          </b>
        </div>
      </div>

      {detail && (
        <div className="teacher-editor attempt-detail-modal">
          <div className="teacher-editor-head">
            <div>
              <span className="teacher-kicker">
                CHI TIẾT BÀI LÀM #{detail.attempt.id} · {detail.attempt.subject_name}
              </span>
              <h2>
                {detail.attempt.student_name} ({detail.attempt.student_code}) — {detail.attempt.quiz_name}
              </h2>
              <p>
                Lớp: <b>{detail.attempt.class_name}</b> · Điểm số:{' '}
                <b>
                  {detail.attempt.diem_10 ?? (Number(detail.attempt.score) / 10).toFixed(2)}/10 ({detail.attempt.score}%)
                </b>{' '}
                · Đúng {detail.attempt.correct_count}/{detail.attempt.total_count} câu · Thời gian làm:{' '}
                {formatSeconds(detail.attempt.duration_seconds)}
              </p>
            </div>
            <button
              type="button"
              className="teacher-icon-button"
              onClick={() => setDetail(null)}
              aria-label="Đóng"
            >
              <X size={17} />
            </button>
          </div>
          <div className="attempt-questions-list">
            {detail.questions.map((qItem, idx) => (
              <div className={`attempt-q-card ${qItem.is_correct ? 'correct' : 'wrong'}`} key={qItem.id}>
                <div className="attempt-q-head">
                  <b>
                    Câu {idx + 1}: {qItem.question_content}
                  </b>
                  <span className={`attempt-q-badge ${qItem.is_correct ? 'ok' : 'err'}`}>
                    {qItem.is_correct ? '✓ Trả lời đúng' : '✗ Trả lời sai'}
                  </span>
                </div>
                <div className="question-answer-preview">
                  {(qItem.answers || []).map((ans) => {
                    const isChosen = Number(ans.id) === Number(qItem.chosen_answer_id);
                    return (
                      <span
                        key={ans.key}
                        className={`${ans.correct ? 'correct' : ''} ${isChosen && !ans.correct ? 'chosen-wrong' : ''}`}
                      >
                        <i>{ans.key}</i>
                        {ans.text}
                        {isChosen && <strong className="chosen-tag">(SV chọn)</strong>}
                        {ans.correct && <Check size={12} />}
                      </span>
                    );
                  })}
                </div>
                {qItem.explanation && <p className="draft-explain">💡 Giải thích: {qItem.explanation}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      {viewMode === 'attempts' ? (
        <div className="teacher-table-wrap">
          <table className="teacher-table">
            <thead>
              <tr>
                <th>Sinh viên</th>
                <th>Lớp / Môn học</th>
                <th>Nội dung / Chủ đề ôn tập</th>
                <th>Kết quả & Điểm số</th>
                <th>Thời gian</th>
                <th>Chi tiết</th>
              </tr>
            </thead>
            <tbody>
              {items.map((row) => (
                <tr key={row.id}>
                  <td>
                    <b>
                      {row.student_name} <span className="code-pill">{row.student_code}</span>
                    </b>
                    <small>{row.student_email}</small>
                  </td>
                  <td>
                    <b>{row.class_name}</b>
                    <small>{row.subject_name}</small>
                  </td>
                  <td>
                    <b>{row.quiz_name}</b>
                    <small>
                      {row.topic_name} · Mã #{row.quiz_code}
                    </small>
                  </td>
                  <td>
                    <span className={`teacher-score ${Number(row.score) >= 50 ? 'good' : 'low'}`}>
                      {row.diem_10 ?? (Number(row.score || 0) / 10).toFixed(1)}/10 ({Number(row.score || 0).toFixed(0)}%)
                    </span>
                    <small>
                      ✓ {row.correct_count} đúng · ✗ {row.incorrect_count} sai
                    </small>
                  </td>
                  <td>
                    <b>{formatDate(row.finished_at)}</b>
                    <small>
                      <Clock3 size={11} /> {formatSeconds(row.duration_seconds)}
                    </small>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="teacher-secondary compact-btn"
                      disabled={detailLoading}
                      onClick={() => openDetail(row.id)}
                    >
                      <Eye size={13} /> Xem bài làm
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {loading ? (
            <div className="teacher-empty" role="status">
              <div className="loader" />
              <b>Đang tải kết quả...</b>
            </div>
          ) : (
            !items.length && (
              <div className="teacher-empty">
                <div>
                  <Search size={20} />
                </div>
                <b>{error ? 'Không tải được kết quả' : 'Chưa có kết quả phù hợp'}</b>
                <span>{error || 'Thử thay đổi bộ lọc môn học, lớp hoặc từ khóa tìm kiếm sinh viên.'}</span>
              </div>
            )
          )}
        </div>
      ) : (
        <div className="teacher-table-wrap">
          <table className="teacher-table">
            <thead>
              <tr>
                <th>Mã SV & Họ tên</th>
                <th>Email liên hệ</th>
                <th>Lớp theo học</th>
                <th>Số lượt ôn tập</th>
                <th>Tổng câu Đúng / Sai</th>
                <th>Điểm trung bình</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {students.map((st) => (
                <tr key={st.student_id}>
                  <td>
                    <b>
                      {st.student_name} <span className="code-pill">{st.student_code}</span>
                    </b>
                    <small>Lần cuối: {formatDate(st.last_attempt_at)}</small>
                  </td>
                  <td>{st.student_email}</td>
                  <td>{st.class_name}</td>
                  <td>
                    <b>{st.attempt_count} lượt</b>
                  </td>
                  <td>
                    ✓ {st.total_correct} đúng · ✗ {st.total_incorrect} sai
                  </td>
                  <td>
                    {st.average_score != null ? (
                      <span className={`teacher-score ${Number(st.average_score) >= 50 ? 'good' : 'low'}`}>
                        {(Number(st.average_score) / 10).toFixed(2)}/10 ({Number(st.average_score).toFixed(1)}%)
                      </span>
                    ) : (
                      <small>Chưa làm bài</small>
                    )}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="teacher-secondary compact-btn"
                      onClick={() => {
                        setQ(st.student_email);
                        setViewMode('attempts');
                        load(null, st.student_email);
                      }}
                    >
                      Xem các lượt làm →
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function formatDate(value) {
  return value
    ? new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
    : '—';
}

function formatSeconds(sec) {
  if (!sec) return '—';
  const m = Math.floor(Number(sec) / 60);
  const s = Number(sec) % 60;
  return `${m}p ${String(s).padStart(2, '0')}s`;
}
