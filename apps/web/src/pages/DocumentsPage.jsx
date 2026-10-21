import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Eye,
  FileText,
  Layers,
  Pencil,
  RefreshCw,
  Replace,
  Sparkles,
  Tag,
  Trash2,
  UploadCloud,
  X
} from 'lucide-react';
import { api } from '../services/api.js';
import '../styles/teacher-pages.css';
import '../styles/documents.css';

export default function DocumentsPage({ onNavigate }) {
  const [subjects, setSubjects] = useState([]);
  const [topics, setTopics] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [subjectId, setSubjectId] = useState('');
  const [topic, setTopic] = useState('');
  const [filterSubject, setFilterSubject] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState('');
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [workingId, setWorkingId] = useState(null);
  const [editId, setEditId] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [editTopic, setEditTopic] = useState('');
  const [questionCount, setQuestionCount] = useState('5');
  const [difficulty, setDifficulty] = useState('2');
  const [chunkViewer, setChunkViewer] = useState(null);
  const [chunksLoading, setChunksLoading] = useState(false);

  async function reload() {
    const params = new URLSearchParams();
    if (filterSubject) params.set('subjectId', filterSubject);
    if (filterStatus) params.set('status', filterStatus);

    const [s, d, t] = await Promise.all([
      api('/learning/subjects'),
      api(`/manage/documents?${params}`),
      api('/manage/topics')
    ]);
    setSubjects(s.items);
    setDocuments(d.items);
    setTopics(t.items);
    if (!subjectId && s.items.length) setSubjectId(String(s.items[0].id));
  }

  useEffect(() => {
    reload()
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [filterSubject, filterStatus]);

  useEffect(() => {
    if (!documents.some((item) => ['cho_xu_ly', 'dang_xu_ly'].includes(item.trang_thai_xu_ly))) return undefined;
    const timer = setInterval(() => reload().catch(() => {}), 2500);
    return () => clearInterval(timer);
  }, [documents]);

  async function upload(event) {
    event.preventDefault();
    if (!file || !subjectId) return;
    const formElement = event.currentTarget;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const body = new FormData();
      body.append('file', file);
      body.append('subjectId', subjectId);
      body.append('title', title.trim() || file.name);
      if (topic.trim()) body.append('topic', topic.trim());
      await api('/manage/documents', { method: 'POST', body });
      setFile(null);
      setTitle('');
      setTopic('');
      formElement.reset();
      setNotice('Đã lưu tài liệu học phần và đưa vào hàng đợi trích xuất, chia đoạn, lập chỉ mục.');
      await reload();
    } catch (e) {
      setError(e.message);
      await reload().catch(() => {});
    } finally {
      setBusy(false);
    }
  }

  async function rename(item) {
    setWorkingId(item.id);
    setError('');
    setNotice('');
    try {
      await api(`/manage/documents/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ title: editTitle.trim(), topic: editTopic.trim() || null })
      });
      setEditId(null);
      setNotice('Đã cập nhật thông tin tài liệu học phần.');
      await reload();
    } catch (e) {
      setError(e.message);
    } finally {
      setWorkingId(null);
    }
  }

  async function replaceFile(item, replacement) {
    if (!replacement) return;
    setWorkingId(item.id);
    setError('');
    setNotice('');
    try {
      const body = new FormData();
      body.append('file', replacement);
      await api(`/manage/documents/${item.id}/file`, { method: 'PUT', body });
      setNotice(`Đã thay tệp “${item.ten_tai_lieu}” và đang lập chỉ mục lại.`);
      await reload();
    } catch (e) {
      setError(e.message);
    } finally {
      setWorkingId(null);
    }
  }

  async function reindex(item) {
    setWorkingId(item.id);
    setError('');
    setNotice('');
    try {
      await api(`/manage/documents/${item.id}/reindex`, { method: 'POST', body: '{}' });
      setNotice(`Đang lập chỉ mục lại tài liệu “${item.ten_tai_lieu}”.`);
      await reload();
    } catch (e) {
      setError(e.message);
      await reload().catch(() => {});
    } finally {
      setWorkingId(null);
    }
  }

  async function remove(item) {
    if (!window.confirm(`Xóa tài liệu “${item.ten_tai_lieu}” và toàn bộ các đoạn chỉ mục liên quan?`)) return;
    setWorkingId(item.id);
    setError('');
    setNotice('');
    try {
      await api(`/manage/documents/${item.id}`, { method: 'DELETE' });
      setNotice(`Đã xóa tài liệu “${item.ten_tai_lieu}”.`);
      if (chunkViewer?.document?.id === item.id) setChunkViewer(null);
      await reload();
    } catch (e) {
      setError(e.message);
    } finally {
      setWorkingId(null);
    }
  }

  async function generateQuestions(item) {
    setWorkingId(item.id);
    setError('');
    setNotice('');
    try {
      const result = await api(`/manage/documents/${item.id}/generate-questions`, {
        method: 'POST',
        body: JSON.stringify({ count: Number(questionCount), difficulty: Number(difficulty) })
      });
      setNotice(
        `AI đã sinh ${result.count} câu hỏi nháp từ tài liệu “${item.ten_tai_lieu}”. Bạn có thể bấm sang Ngân hàng câu hỏi để duyệt.`
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setWorkingId(null);
    }
  }

  async function viewChunks(item) {
    setChunksLoading(true);
    setError('');
    try {
      const data = await api(`/manage/documents/${item.id}/chunks`);
      setChunkViewer(data);
    } catch (e) {
      setError(e.message);
    } finally {
      setChunksLoading(false);
    }
  }

  const uploadTopics = useMemo(
    () => topics.filter((t) => !subjectId || String(t.subject_id) === String(subjectId)),
    [topics, subjectId]
  );

  return (
    <section className="teacher-page">
      <header className="teacher-heading">
        <div>
          <span className="teacher-kicker">KHO TRI THỨC HỌC PHẦN & PIPELINE RAG</span>
          <h1>Tài liệu học phần & Trạng thái lập chỉ mục</h1>
          <p>
            Tải lên giáo trình, slide bài giảng (PDF, DOCX, PPTX) gắn với môn học và chủ đề để trích xuất văn bản, chia
            đoạn (chunking), lập chỉ mục Vector DB và sinh câu hỏi nháp bằng AI.
          </p>
        </div>
        {onNavigate && (
          <button className="teacher-secondary" onClick={() => onNavigate('manage')}>
            <Sparkles size={15} /> Mở Duyệt câu hỏi AI
          </button>
        )}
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
      {!subjects.length && !loading && (
        <div className="teacher-error" role="status">
          Tài khoản chưa được phân công môn học. Hãy nhờ quản trị viên phân công trước khi tải tài liệu.
        </div>
      )}

      <form className="document-upload" onSubmit={upload}>
        <div className="document-upload-icon">
          <UploadCloud size={22} />
        </div>
        <div className="document-upload-copy">
          <h2>Tải lên tài liệu học phần vào kho tri thức RAG</h2>
          <p>Hỗ trợ định dạng PDF, DOCX, PPTX · Tối đa 50 MB · Tự động tách đoạn, gắn metadata trang/slide & lập chỉ mục.</p>
        </div>
        <div className="document-upload-fields">
          <label>
            Môn học
            <select required value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
              <option value="">Chọn môn được phân công</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Chủ đề tài liệu
            <input
              list="doc-topics-datalist"
              maxLength={150}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Chọn hoặc nhập chủ đề (VD: Mô hình OSI)"
            />
            <datalist id="doc-topics-datalist">
              {uploadTopics.map((t) => (
                <option key={t.id} value={t.name} />
              ))}
            </datalist>
          </label>
          <label className="document-file">
            Tiêu đề hiển thị (trích dẫn nguồn)
            <input
              maxLength={200}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ví dụ: Giáo trình Mạng máy tính - Chương 1 & 2"
            />
          </label>
          <label className="document-file">
            Chọn tệp học liệu (PDF, DOCX, PPTX)
            <input
              required
              type="file"
              accept=".pdf,.docx,.pptx"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
          </label>
        </div>
        <button className="teacher-primary" disabled={!file || !subjectId || busy || loading}>
          {busy ? (
            <>
              <RefreshCw size={14} className="spin-icon" /> Đang tải lên & xử lý...
            </>
          ) : (
            <>
              <UploadCloud size={14} /> Tải lên và lập chỉ mục
            </>
          )}
        </button>
      </form>

      {chunkViewer && (
        <div className="teacher-editor chunk-viewer-modal">
          <div className="teacher-editor-head">
            <div>
              <span className="teacher-kicker">
                CHI TIẾT CHỈ MỤC TÀI LIỆU · {chunkViewer.document.subject_name}
              </span>
              <h2>{chunkViewer.document.ten_tai_lieu}</h2>
            </div>
            <button
              type="button"
              className="teacher-icon-button"
              onClick={() => setChunkViewer(null)}
              aria-label="Đóng"
            >
              <X size={17} />
            </button>
          </div>
          <div className="chunk-viewer-summary">
            <span>
              <Layers size={14} /> <b>{chunkViewer.chunks.length} đoạn văn bản (chunks)</b> đã tách
            </span>
            {chunkViewer.tasks?.[0] && (
              <span>
                Mô hình embedding: <b>{chunkViewer.tasks[0].model || 'bge-m3'}</b> · Kích thước đoạn:{' '}
                <b>{chunkViewer.tasks[0].chunk_size || 900}</b> (overlap {chunkViewer.tasks[0].overlap || 120})
              </span>
            )}
          </div>
          <div className="chunk-viewer-list">
            {chunkViewer.chunks.map((c) => (
              <div className="chunk-card" key={c.id}>
                <div className="chunk-card-head">
                  <b>
                    Đoạn #{c.chunk_index} {c.section_title ? `— ${c.section_title}` : ''}
                  </b>
                  <span>
                    Trang/Slide {c.page || 1} · ~{c.tokens || 0} tokens · UUID: {c.id.slice(0, 8)}...
                  </span>
                </div>
                <p>{c.text}</p>
              </div>
            ))}
            {!chunkViewer.chunks.length && (
              <p className="detail-q-empty">Chưa có đoạn văn bản nào được lưu cho tài liệu này.</p>
            )}
          </div>
        </div>
      )}

      <div className="teacher-documents">
        <div className="documents-heading">
          <div>
            <span className="teacher-kicker">QUẢN LÝ TÀI LIỆU & CHỈ MỤC</span>
            <h2>Thư viện tài liệu học phần ({documents.length})</h2>
          </div>
          <div className="doc-filter-controls">
            <select value={filterSubject} onChange={(e) => setFilterSubject(e.target.value)}>
              <option value="">Tất cả môn học</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
              <option value="">Mọi trạng thái lập chỉ mục</option>
              <option value="hoan_tat">Đã lập chỉ mục</option>
              <option value="dang_xu_ly">Đang lập chỉ mục</option>
              <option value="cho_xu_ly">Chờ xử lý</option>
              <option value="loi">Lỗi xử lý</option>
            </select>
          </div>
        </div>

        <div className="draft-settings">
          <span>
            <Sparkles size={13} /> Cấu hình khi bấm nút <b>Sinh câu hỏi nháp bằng AI</b> trên từng tài liệu:
          </span>
          <label>
            Số lượng
            <select value={questionCount} onChange={(e) => setQuestionCount(e.target.value)}>
              {[3, 5, 10, 15, 20].map((n) => (
                <option value={n} key={n}>
                  {n} câu
                </option>
              ))}
            </select>
          </label>
          <label>
            Độ khó
            <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
              <option value="1">Dễ</option>
              <option value="2">Trung bình</option>
              <option value="3">Khó</option>
            </select>
          </label>
        </div>

        {loading ? (
          <div className="teacher-empty" role="status">
            <div className="loader" />
            <b>Đang tải danh sách tài liệu...</b>
          </div>
        ) : documents.length ? (
          <div className="document-list">
            {documents.map((item) => (
              <article className="document-row" key={item.id}>
                <div className="document-file-icon">
                  <FileText size={18} />
                </div>
                <div className="document-main">
                  {editId === item.id ? (
                    <div className="document-rename">
                      <input
                        autoFocus
                        value={editTitle}
                        maxLength={200}
                        placeholder="Tên tài liệu"
                        onChange={(e) => setEditTitle(e.target.value)}
                      />
                      <input
                        value={editTopic}
                        maxLength={150}
                        placeholder="Chủ đề"
                        onChange={(e) => setEditTopic(e.target.value)}
                      />
                      <button type="button" disabled={workingId === item.id} onClick={() => rename(item)}>
                        Lưu
                      </button>
                      <button type="button" onClick={() => setEditId(null)}>
                        Hủy
                      </button>
                    </div>
                  ) : (
                    <>
                      <h3>{item.ten_tai_lieu}</h3>
                      <p>
                        {item.ten_file_goc} · <b>{item.subject_name}</b>
                        {item.topic_name && (
                          <span className="doc-topic-pill">
                            <Tag size={10} /> {item.topic_name}
                          </span>
                        )}
                      </p>
                    </>
                  )}
                  <div className="document-meta">
                    <span>{item.loai_file.toUpperCase()}</span>
                    <span>{item.so_trang_slide || 1} trang/slide</span>
                    <span>{item.chunk_count || 0} đoạn (chunks)</span>
                    <span>{formatSize(item.kich_thuoc_bytes)}</span>
                  </div>
                </div>
                <div className="document-index-state">
                  <span className={`doc-status ${item.trang_thai_xu_ly}`}>
                    {statusLabel(item.trang_thai_xu_ly)}
                  </span>
                  {item.loi_xu_ly && <small title={item.loi_xu_ly}>{item.loi_xu_ly}</small>}
                </div>
                <div className="document-row-actions">
                  <button
                    title="Xem các đoạn văn bản đã tách (Chunks)"
                    aria-label={`Xem đoạn văn ${item.ten_tai_lieu}`}
                    disabled={chunksLoading}
                    onClick={() => viewChunks(item)}
                  >
                    <Eye size={14} />
                  </button>
                  <button
                    title="Sửa tiêu đề và chủ đề"
                    aria-label={`Đổi tên ${item.ten_tai_lieu}`}
                    onClick={() => {
                      setEditId(item.id);
                      setEditTitle(item.ten_tai_lieu);
                      setEditTopic(item.topic_name === 'Chưa phân loại chủ đề' ? '' : item.topic_name || '');
                    }}
                  >
                    <Pencil size={14} />
                  </button>
                  <label className="document-replace" title="Thay tệp tài liệu mới">
                    <Replace size={14} />
                    <input
                      type="file"
                      accept=".pdf,.docx,.pptx"
                      aria-label={`Thay tệp ${item.ten_tai_lieu}`}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        replaceFile(item, f);
                      }}
                    />
                  </label>
                  <button
                    title="Lập chỉ mục lại"
                    aria-label={`Lập chỉ mục lại ${item.ten_tai_lieu}`}
                    disabled={workingId === item.id}
                    onClick={() => reindex(item)}
                  >
                    <RefreshCw size={14} className={workingId === item.id ? 'spin-icon' : ''} />
                  </button>
                  <button
                    title="Sinh câu hỏi nháp bằng AI từ tài liệu này"
                    aria-label={`Sinh câu hỏi từ ${item.ten_tai_lieu}`}
                    disabled={item.trang_thai_xu_ly !== 'hoan_tat' || workingId === item.id}
                    onClick={() => generateQuestions(item)}
                  >
                    <BookOpen size={14} />
                  </button>
                  <button
                    title="Xóa tài liệu và chỉ mục"
                    aria-label={`Xóa ${item.ten_tai_lieu}`}
                    disabled={workingId === item.id}
                    onClick={() => remove(item)}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="teacher-empty">
            <div>
              <FileText size={20} />
            </div>
            <b>Chưa có tài liệu học phần phù hợp</b>
            <span>Tải lên giáo trình hoặc slide bài giảng để lập chỉ mục phục vụ hỏi đáp RAG và sinh câu hỏi.</span>
          </div>
        )}
      </div>
    </section>
  );
}

function statusLabel(value) {
  return (
    {
      cho_xu_ly: 'Đang chờ xử lý',
      dang_xu_ly: 'Đang lập chỉ mục',
      hoan_tat: 'Đã lập chỉ mục',
      loi: 'Lỗi xử lý'
    }[value] || value
  );
}

function formatSize(value) {
  if (!value) return '—';
  return value < 1024 * 1024 ? `${Math.ceil(value / 1024)} KB` : `${(value / 1024 / 1024).toFixed(1)} MB`;
}
