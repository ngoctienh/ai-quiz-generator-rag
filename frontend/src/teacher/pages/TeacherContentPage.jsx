import { useEffect, useMemo, useState } from 'react';
import {
  BookOpenText,
  Check,
  Eye,
  FilePlus2,
  FileQuestion,
  Pencil,
  Search,
  Tag,
  Trash2,
  X
} from 'lucide-react';
import { api } from '../services/api.js';
import '../styles/teacher-pages.css';

const blank = {
  subjectId: '',
  topic: '',
  title: '',
  content: '',
  status: 'DA_DANG',
  questionIds: []
};

export default function TeacherContentPage() {
  const [subjects, setSubjects] = useState([]);
  const [topics, setTopics] = useState([]);
  const [items, setItems] = useState([]);
  const [subjectQuestions, setSubjectQuestions] = useState([]);

  const [filter, setFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [form, setForm] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function load() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filter) params.set('subjectId', filter);
      if (statusFilter) params.set('status', statusFilter);

      const [s, c, t] = await Promise.all([
        api('/learning/subjects'),
        api(`/manage/learning-content?${params}`),
        api(`/manage/topics${filter ? `?subjectId=${filter}` : ''}`)
      ]);
      setSubjects(s.items);
      setItems(c.items);
      setTopics(t.items);
      setError('');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, [filter, statusFilter]);

  useEffect(() => {
    if (!form?.subjectId) {
      setSubjectQuestions([]);
      return;
    }
    api(`/manage/questions?subjectId=${form.subjectId}`)
      .then((res) => setSubjectQuestions(res.items || []))
      .catch(() => setSubjectQuestions([]));
  }, [form?.subjectId]);

  const shown = useMemo(
    () =>
      items.filter((item) =>
        `${item.tieu_de} ${item.chu_de} ${item.noi_dung} ${item.subject_name}`
          .toLocaleLowerCase('vi')
          .includes(search.toLocaleLowerCase('vi'))
      ),
    [items, search]
  );

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const editing = form.id;
      await api(`/manage/learning-content${editing ? `/${editing}` : ''}`, {
        method: editing ? 'PATCH' : 'POST',
        body: JSON.stringify({
          subjectId: Number(form.subjectId),
          topic: form.topic.trim(),
          title: form.title.trim(),
          content: form.content.trim(),
          status: form.status || 'DA_DANG',
          questionIds: form.questionIds || []
        })
      });
      setForm(null);
      setNotice(editing ? 'Đã cập nhật nội dung ôn tập.' : 'Đã tạo nội dung ôn tập mới.');
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(item) {
    if (!window.confirm(`Xóa nội dung ôn tập “${item.tieu_de}”?`)) return;
    setDeletingId(item.id);
    setError('');
    setNotice('');
    try {
      await api(`/manage/learning-content/${item.id}`, { method: 'DELETE' });
      setNotice('Đã xóa nội dung ôn tập.');
      if (viewing?.id === item.id) setViewing(null);
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setDeletingId(null);
    }
  }

  function toggleQuestionInForm(qId) {
    setForm((old) => {
      const current = old.questionIds || [];
      const next = current.includes(qId) ? current.filter((x) => x !== qId) : [...current, qId];
      return { ...old, questionIds: next };
    });
  }

  function selectAllMatchingTopicQuestions() {
    if (!form?.topic) return;
    const topicLower = form.topic.trim().toLocaleLowerCase('vi');
    const matchingIds = subjectQuestions
      .filter((q) => (q.topic_name || '').toLocaleLowerCase('vi') === topicLower)
      .map((q) => q.id);
    if (!matchingIds.length) {
      const allIds = subjectQuestions.map((q) => q.id);
      setForm((old) => ({ ...old, questionIds: allIds }));
    } else {
      setForm((old) => ({
        ...old,
        questionIds: [...new Set([...(old.questionIds || []), ...matchingIds])]
      }));
    }
  }

  const formTopics = useMemo(
    () => topics.filter((t) => !form?.subjectId || String(t.subject_id) === String(form.subjectId)),
    [topics, form?.subjectId]
  );

  return (
    <section className="teacher-page">
      <header className="teacher-heading">
        <div>
          <span className="teacher-kicker">BIÊN SOẠN HỌC LIỆU & BỘ CÂU HỎI ÔN TẬP</span>
          <h1>Quản lý nội dung ôn tập</h1>
          <p>
            Tổ chức kiến thức trọng tâm theo môn học, chủ đề và gắn bộ câu hỏi trắc nghiệm để sinh viên chọn ôn tập.
          </p>
        </div>
        <button
          className="teacher-primary"
          disabled={!subjects.length || loading}
          onClick={() =>
            setForm({
              ...blank,
              subjectId: String(filter || subjects[0]?.id || '')
            })
          }
        >
          <FilePlus2 size={16} /> Thêm nội dung ôn tập
        </button>
      </header>

      {error && (
        <div className="teacher-error">
          <span>{error}</span>
          <button onClick={() => setError('')}>
            <X size={14} />
          </button>
        </div>
      )}
      {notice && (
        <div className="teacher-success">
          <span>{notice}</span>
          <button onClick={() => setNotice('')}>
            <X size={14} />
          </button>
        </div>
      )}

      <div className="teacher-toolbar">
        <label className="teacher-select">
          <span>Môn học</span>
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">Tất cả môn được phân công</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="teacher-select">
          <span>Trạng thái</span>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">Tất cả trạng thái</option>
            <option value="DA_DANG">Đã đăng (Công khai cho SV)</option>
            <option value="NHAP">Bản nháp</option>
          </select>
        </label>
        <label className="teacher-search">
          <Search size={15} />
          <input
            placeholder="Tìm theo chủ đề, tiêu đề hoặc nội dung..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <span className="teacher-count">{shown.length} nội dung ôn tập</span>
      </div>

      {form && (
        <form className="teacher-editor" onSubmit={save}>
          <div className="teacher-editor-head">
            <div>
              <span className="teacher-kicker">{form.id ? 'CẬP NHẬT HỌC LIỆU' : 'THÊM HỌC LIỆU MỚI'}</span>
              <h2>{form.id ? `Chỉnh sửa nội dung #${form.id}` : 'Tạo nội dung ôn tập mới'}</h2>
            </div>
            <button type="button" className="teacher-icon-button" onClick={() => setForm(null)} aria-label="Đóng">
              <X size={17} />
            </button>
          </div>

          <div className="teacher-form-grid">
            <label>
              Môn học
              <select
                required
                value={form.subjectId}
                onChange={(e) => setForm({ ...form, subjectId: e.target.value, questionIds: [] })}
              >
                <option value="">Chọn môn học</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Chủ đề ôn tập
              <input
                required
                list="content-topics-datalist"
                maxLength={150}
                placeholder="Ví dụ: Mô hình OSI và TCP/IP"
                value={form.topic}
                onChange={(e) => setForm({ ...form, topic: e.target.value })}
              />
              <datalist id="content-topics-datalist">
                {formTopics.map((t) => (
                  <option key={t.id} value={t.name} />
                ))}
              </datalist>
            </label>
            <label>
              Tiêu đề nội dung ôn tập
              <input
                required
                maxLength={200}
                placeholder="Ví dụ: Tổng hợp trọng tâm Chương 1"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </label>
            <label>
              Trạng thái hiển thị
              <select
                value={form.status || 'DA_DANG'}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                <option value="DA_DANG">Đã đăng (Hiển thị cho sinh viên)</option>
                <option value="NHAP">Bản nháp (Đang biên soạn)</option>
              </select>
            </label>
            <label className="teacher-span-2">
              Nội dung kiến thức & Hướng dẫn ôn tập
              <textarea
                required
                rows={7}
                maxLength={50000}
                placeholder="Nhập tóm tắt lý thuyết, công thức, lưu ý trọng tâm cho chủ đề này..."
                value={form.content}
                onChange={(e) => setForm({ ...form, content: e.target.value })}
              />
            </label>
          </div>

          <div className="linked-questions-box">
            <div className="linked-questions-head">
              <div>
                <b>Gắn câu hỏi trắc nghiệm vào nội dung ôn tập</b>
                <span>
                  Đã chọn {(form.questionIds || []).length} / {subjectQuestions.length} câu hỏi trong môn học
                </span>
              </div>
              {subjectQuestions.length > 0 && (
                <button
                  type="button"
                  className="teacher-secondary"
                  onClick={selectAllMatchingTopicQuestions}
                >
                  <Check size={13} /> Chọn nhanh câu hỏi cùng chủ đề
                </button>
              )}
            </div>
            <div className="linked-questions-list">
              {subjectQuestions.length ? (
                subjectQuestions.map((q) => (
                  <label key={q.id} className="linked-question-row">
                    <input
                      type="checkbox"
                      checked={(form.questionIds || []).includes(q.id)}
                      onChange={() => toggleQuestionInForm(q.id)}
                    />
                    <span className="lq-content">{q.content}</span>
                    {q.topic_name && <small className="lq-topic">{q.topic_name}</small>}
                    <small className="lq-diff">
                      {['', 'Dễ', 'TB', 'Khó'][q.difficulty] || 'TB'}
                    </small>
                  </label>
                ))
              ) : (
                <div className="linked-questions-empty">
                  Chưa có câu hỏi thuộc môn học này. Bạn có thể tạo thêm trong mục Ngân hàng câu hỏi.
                </div>
              )}
            </div>
          </div>

          <div className="teacher-form-actions">
            <button type="button" className="teacher-secondary" onClick={() => setForm(null)}>
              Hủy
            </button>
            <button className="teacher-primary" disabled={busy}>
              {busy ? 'Đang lưu...' : 'Lưu nội dung ôn tập'}
            </button>
          </div>
        </form>
      )}

      {viewing && (
        <div className="teacher-editor content-detail-modal">
          <div className="teacher-editor-head">
            <div>
              <span className="teacher-kicker">
                {viewing.subject_name} · {viewing.chu_de}
              </span>
              <h2>{viewing.tieu_de}</h2>
            </div>
            <button
              type="button"
              className="teacher-icon-button"
              onClick={() => setViewing(null)}
              aria-label="Đóng"
            >
              <X size={17} />
            </button>
          </div>
          <div className="content-detail-body">{viewing.noi_dung}</div>
          <div className="content-detail-questions">
            <h3>
              <FileQuestion size={16} /> Câu hỏi trắc nghiệm gắn với nội dung này ({viewing.questions?.length || 0} câu)
            </h3>
            {viewing.questions?.length ? (
              <div className="detail-q-list">
                {viewing.questions.map((q, idx) => (
                  <div className="detail-q-item" key={q.id}>
                    <b>Câu {idx + 1}:</b> <span>{q.content}</span>
                    <small>({['', 'Dễ', 'Trung bình', 'Khó'][q.difficulty] || 'Trung bình'})</small>
                  </div>
                ))}
              </div>
            ) : (
              <p className="detail-q-empty">Chưa gắn câu hỏi trắc nghiệm nào cho nội dung này.</p>
            )}
          </div>
        </div>
      )}

      {loading ? (
        <div className="teacher-empty" role="status">
          <div>
            <BookOpenText size={21} />
          </div>
          <b>Đang tải nội dung ôn tập...</b>
        </div>
      ) : !subjects.length && !items.length ? (
        <div className="teacher-empty">
          <div>
            <BookOpenText size={21} />
          </div>
          <b>Bạn chưa được phân công môn học</b>
          <span>Liên hệ quản trị viên để được phân công trước khi tạo học liệu.</span>
        </div>
      ) : (
        <div className="content-grid">
          {shown.map((item) => (
            <article className="content-card" key={item.id}>
              <div className="content-card-top">
                <span className="subject-chip">
                  <BookOpenText size={13} />
                  {item.subject_name}
                </span>
                <div className="content-actions">
                  <button
                    title="Xem chi tiết & câu hỏi"
                    aria-label={`Xem ${item.tieu_de}`}
                    onClick={() => setViewing(item)}
                  >
                    <Eye size={14} />
                  </button>
                  <button
                    title="Sửa nội dung"
                    aria-label={`Sửa ${item.tieu_de}`}
                    onClick={() =>
                      setForm({
                        id: item.id,
                        subjectId: String(item.mon_id),
                        topic: item.chu_de,
                        title: item.tieu_de,
                        content: item.noi_dung,
                        status: item.trang_thai || 'DA_DANG',
                        questionIds: item.question_ids || []
                      })
                    }
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    title="Xóa nội dung"
                    aria-label={`Xóa ${item.tieu_de}`}
                    disabled={deletingId === item.id}
                    onClick={() => remove(item)}
                  >
                    {deletingId === item.id ? '…' : <Trash2 size={14} />}
                  </button>
                </div>
              </div>
              <div className="content-meta-badges">
                <span className="content-topic">
                  <Tag size={11} /> {item.chu_de}
                </span>
                <span className={`content-status-badge ${item.trang_thai === 'DA_DANG' ? 'published' : 'draft'}`}>
                  {item.trang_thai === 'DA_DANG' ? 'Đã đăng' : 'Bản nháp'}
                </span>
              </div>
              <h2>{item.tieu_de}</h2>
              <p>{item.noi_dung}</p>
              <footer className="content-card-footer">
                <span>
                  <FileQuestion size={12} /> {item.question_count || 0} câu hỏi ôn tập
                </span>
                <span>Cập nhật {formatDate(item.updated_at)}</span>
              </footer>
            </article>
          ))}
          {!shown.length && (
            <div className="teacher-empty">
              <div>
                <BookOpenText size={21} />
              </div>
              <b>{items.length ? 'Không tìm thấy học liệu phù hợp' : 'Chưa có nội dung ôn tập'}</b>
              <span>
                {items.length
                  ? 'Thử từ khóa khác hoặc bỏ bộ lọc môn học.'
                  : 'Thêm nội dung ôn tập để xây dựng học liệu và bộ câu hỏi theo chủ đề cho môn học của bạn.'}
              </span>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function formatDate(value) {
  return value
    ? new Intl.DateTimeFormat('vi-VN', { day: 'numeric', month: 'short', year: 'numeric' }).format(
        new Date(value)
      )
    : '—';
}
