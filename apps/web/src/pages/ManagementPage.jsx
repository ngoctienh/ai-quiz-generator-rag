import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCheck,
  CircleAlert,
  FileQuestion,
  Pencil,
  Plus,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  X
} from 'lucide-react';
import { api } from '../services/api.js';
import '../styles/teacher-pages.css';
import '../styles/questions-management.css';

const fresh = (subjectId = '', topic = '') => ({
  subjectId: String(subjectId),
  topic: topic || '',
  content: '',
  explanation: '',
  difficulty: 2,
  answers: ['A', 'B', 'C', 'D'].map((key, i) => ({ key, text: '', correct: i === 0 }))
});

export default function ManagementPage() {
  const [tab, setTab] = useState('questions');
  const [questions, setQuestions] = useState([]);
  const [drafts, setDrafts] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [topics, setTopics] = useState([]);
  const [documents, setDocuments] = useState([]);

  const [subjectFilter, setSubjectFilter] = useState('');
  const [topicFilter, setTopicFilter] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [draftStatusFilter, setDraftStatusFilter] = useState('all');
  const [search, setSearch] = useState('');

  const [editor, setEditor] = useState(null);
  const [draftEditor, setDraftEditor] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  // AI Generation state inside Drafts tab
  const [genForm, setGenForm] = useState({
    subjectId: '',
    topicId: '',
    documentId: '',
    count: '5',
    difficulty: '2'
  });
  const [generating, setGenerating] = useState(false);

  async function reload() {
    setLoading(true);
    try {
      const qParams = new URLSearchParams();
      if (subjectFilter) qParams.set('subjectId', subjectFilter);
      if (topicFilter) qParams.set('topicId', topicFilter);
      if (difficultyFilter) qParams.set('difficulty', difficultyFilter);
      if (sourceFilter) qParams.set('source', sourceFilter);

      const dParams = new URLSearchParams();
      if (subjectFilter) dParams.set('subjectId', subjectFilter);
      if (draftStatusFilter) dParams.set('status', draftStatusFilter);

      const [q, d, s, t, docs] = await Promise.all([
        api(`/manage/questions?${qParams}`),
        api(`/manage/ai-drafts?${dParams}`),
        api('/learning/subjects'),
        api(`/manage/topics${subjectFilter ? `?subjectId=${subjectFilter}` : ''}`),
        api('/manage/documents')
      ]);

      setQuestions(q.items);
      setDrafts(d.items);
      setSubjects(s.items);
      setTopics(t.items);
      setDocuments(docs.items);
      if (!genForm.subjectId && s.items.length) {
        setGenForm((old) => ({ ...old, subjectId: String(s.items[0].id) }));
      }
      setError('');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    reload().catch((e) => setError(e.message));
  }, [subjectFilter, topicFilter, difficultyFilter, sourceFilter, draftStatusFilter]);

  async function saveQuestion(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const editing = editor.id;
      await api(`/manage/questions${editing ? `/${editing}` : ''}`, {
        method: editing ? 'PATCH' : 'POST',
        body: JSON.stringify({
          ...editor,
          subjectId: Number(editor.subjectId),
          difficulty: Number(editor.difficulty),
          topic: editor.topic?.trim() || null,
          explanation: editor.explanation?.trim() || null
        })
      });
      setEditor(null);
      setNotice(editing ? 'Đã cập nhật câu hỏi thành công.' : 'Đã thêm câu hỏi mới vào ngân hàng.');
      await reload();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteQuestion(row) {
    if (!window.confirm(`Xóa câu hỏi “${row.content}” khỏi ngân hàng câu hỏi?`)) return;
    setError('');
    setNotice('');
    try {
      await api(`/manage/questions/${row.id}`, { method: 'DELETE' });
      setNotice('Đã xóa câu hỏi khỏi ngân hàng.');
      await reload();
    } catch (e) {
      setError(e.message);
    }
  }

  async function saveDraft(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api(`/manage/ai-drafts/${draftEditor.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          subjectId: Number(draftEditor.mon_id),
          topic: draftEditor.topic_name || null,
          content: draftEditor.noi_dung,
          difficulty: Number(draftEditor.do_kho),
          explanation: draftEditor.giai_thich || '',
          answers: draftEditor.answers
        })
      });
      setDraftEditor(null);
      setNotice('Đã lưu nội dung biên tập bản nháp AI.');
      await reload();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function review(id, decision) {
    setError('');
    setNotice('');
    let reason;
    if (decision === 'reject') {
      reason = window.prompt('Nhập lý do từ chối bản nháp AI:', 'Nội dung câu hỏi cần chỉnh sửa rõ hơn');
      if (!reason?.trim()) return;
    }
    try {
      await api(`/manage/ai-drafts/${id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({ decision, ...(reason ? { reason } : {}) })
      });
      setNotice(
        decision === 'approve'
          ? 'Đã duyệt câu hỏi AI và lưu vào Ngân hàng câu hỏi.'
          : 'Đã từ chối bản nháp câu hỏi AI.'
      );
      await reload();
    } catch (e) {
      setError(e.message);
    }
  }

  async function approveAllPending() {
    const pendingCount = drafts.filter((d) => d.trang_thai === 'cho_duyet').length;
    if (!pendingCount) return;
    if (!window.confirm(`Duyệt toàn bộ ${pendingCount} câu hỏi nháp AI đang chờ vào ngân hàng câu hỏi?`)) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await api('/manage/ai-drafts/batch-approve', {
        method: 'POST',
        body: JSON.stringify({ subjectId: subjectFilter ? Number(subjectFilter) : null })
      });
      setNotice(`Đã duyệt hàng loạt ${res.approvedCount} câu hỏi AI vào ngân hàng.`);
      await reload();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function generateByAI(event) {
    event.preventDefault();
    if (!genForm.subjectId) return;
    setGenerating(true);
    setError('');
    setNotice('');
    try {
      const res = await api('/manage/ai-drafts/generate', {
        method: 'POST',
        body: JSON.stringify({
          subjectId: Number(genForm.subjectId),
          topicId: genForm.topicId ? Number(genForm.topicId) : null,
          documentId: genForm.documentId ? Number(genForm.documentId) : null,
          count: Number(genForm.count),
          difficulty: Number(genForm.difficulty)
        })
      });
      setNotice(`AI đã sinh ${res.count} câu hỏi nháp mới kèm giải thích và nguồn trích dẫn.`);
      setTab('drafts');
      await reload();
    } catch (e) {
      setError(e.message);
    } finally {
      setGenerating(false);
    }
  }

  function answerChange(set, index, patch) {
    set((v) => ({
      ...v,
      answers: v.answers.map((answer, i) => ({
        ...answer,
        ...(i === index ? patch : {}),
        ...(patch.correct && index !== i ? { correct: false } : {})
      }))
    }));
  }

  const pending = useMemo(
    () => drafts.filter((draft) => draft.trang_thai === 'cho_duyet').length,
    [drafts]
  );

  const visibleQuestions = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('vi');
    return term
      ? questions.filter((row) =>
          `${row.content} ${row.subject_name} ${row.topic_name || ''} ${row.explanation || ''} ${(row.answers || [])
            .map((answer) => answer.text)
            .join(' ')}`
            .toLocaleLowerCase('vi')
            .includes(term)
        )
      : questions;
  }, [questions, search]);

  const genSubjectDocs = useMemo(
    () =>
      documents.filter(
        (d) => String(d.mon_id) === String(genForm.subjectId) && d.trang_thai_xu_ly === 'hoan_tat'
      ),
    [documents, genForm.subjectId]
  );

  const genSubjectTopics = useMemo(
    () => topics.filter((t) => !genForm.subjectId || String(t.subject_id) === String(genForm.subjectId)),
    [topics, genForm.subjectId]
  );

  return (
    <section className="teacher-page">
      <header className="teacher-heading">
        <div>
          <span className="teacher-kicker">GIẢNG VIÊN · QUẢN LÝ NGÂN HÀNG ĐỀ & AI</span>
          <h1>Ngân hàng câu hỏi & Duyệt câu hỏi AI</h1>
          <p>
            Thêm, sửa, xóa câu hỏi trắc nghiệm theo môn học/chủ đề; sinh câu hỏi nháp bằng AI từ tài liệu và duyệt vào
            ngân hàng.
          </p>
        </div>
        <div className="heading-actions">
          {tab === 'drafts' && pending > 0 && (
            <button className="teacher-secondary" disabled={busy} onClick={approveAllPending}>
              <CheckCheck size={16} /> Duyệt tất cả ({pending})
            </button>
          )}
          <button
            className="teacher-primary"
            disabled={!subjects.length || loading}
            onClick={() => {
              setTab('questions');
              setEditor(fresh(subjectFilter || subjects[0]?.id));
            }}
          >
            <Plus size={16} /> Thêm câu hỏi mới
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
      {notice && (
        <div className="teacher-success">
          <span>{notice}</span>
          <button onClick={() => setNotice('')}>
            <X size={14} />
          </button>
        </div>
      )}

      <div className="question-workspace">
        <div className="question-tabs">
          <button className={tab === 'questions' ? 'active' : ''} onClick={() => setTab('questions')}>
            <FileQuestion size={15} /> Ngân hàng câu hỏi <span>{questions.length}</span>
          </button>
          <button className={tab === 'drafts' ? 'active' : ''} onClick={() => setTab('drafts')}>
            <ShieldCheck size={15} /> Duyệt câu hỏi AI{' '}
            <span className={pending ? 'pending-count' : ''}>{pending} chờ duyệt</span>
          </button>
          <div className="question-filters-bar">
            <label className="question-filter">
              Môn học
              <select
                value={subjectFilter}
                onChange={(e) => {
                  setSubjectFilter(e.target.value);
                  setTopicFilter('');
                }}
              >
                <option value="">Tất cả môn</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            {tab === 'questions' ? (
              <>
                <label className="question-filter">
                  Chủ đề
                  <select value={topicFilter} onChange={(e) => setTopicFilter(e.target.value)}>
                    <option value="">Tất cả chủ đề</option>
                    {topics.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="question-filter">
                  Độ khó
                  <select value={difficultyFilter} onChange={(e) => setDifficultyFilter(e.target.value)}>
                    <option value="">Mọi mức độ</option>
                    <option value="1">Dễ</option>
                    <option value="2">Trung bình</option>
                    <option value="3">Khó</option>
                  </select>
                </label>
                <label className="question-filter">
                  Nguồn
                  <select value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)}>
                    <option value="">Tất cả</option>
                    <option value="THU_CONG">Thủ công</option>
                    <option value="AI">Do AI sinh</option>
                  </select>
                </label>
              </>
            ) : (
              <label className="question-filter">
                Trạng thái
                <select value={draftStatusFilter} onChange={(e) => setDraftStatusFilter(e.target.value)}>
                  <option value="all">Tất cả bản nháp</option>
                  <option value="cho_duyet">Chờ duyệt</option>
                  <option value="da_duyet">Đã duyệt</option>
                  <option value="tu_choi">Đã từ chối</option>
                </select>
              </label>
            )}
          </div>
        </div>

        {editor && (
          <form className="teacher-editor" onSubmit={saveQuestion}>
            <EditorHeading
              title={editor.id ? `Sửa câu hỏi #${editor.id}` : 'Thêm câu hỏi trắc nghiệm mới'}
              onClose={() => setEditor(null)}
            />
            <QuestionFields
              value={editor}
              setValue={setEditor}
              subjects={subjects}
              topics={topics}
              onAnswer={(i, patch) => answerChange(setEditor, i, patch)}
            />
            <div className="teacher-form-actions">
              <button type="button" className="teacher-secondary" onClick={() => setEditor(null)}>
                Hủy
              </button>
              <button className="teacher-primary" disabled={busy}>
                <Save size={14} />
                {busy ? 'Đang lưu...' : 'Lưu câu hỏi'}
              </button>
            </div>
          </form>
        )}

        {draftEditor && (
          <form className="teacher-editor" onSubmit={saveDraft}>
            <EditorHeading title={`Biên tập câu hỏi nháp AI #${draftEditor.id}`} onClose={() => setDraftEditor(null)} />
            <QuestionFields
              value={{
                subjectId: String(draftEditor.mon_id),
                topic: draftEditor.topic_name || '',
                content: draftEditor.noi_dung,
                explanation: draftEditor.giai_thich || '',
                difficulty: draftEditor.do_kho,
                answers: draftEditor.answers || []
              }}
              setValue={(update) =>
                setDraftEditor((old) => {
                  const current = {
                    subjectId: String(old.mon_id),
                    topic: old.topic_name || '',
                    content: old.noi_dung,
                    explanation: old.giai_thich || '',
                    difficulty: old.do_kho,
                    answers: old.answers
                  };
                  const next = typeof update === 'function' ? update(current) : update;
                  return {
                    ...old,
                    mon_id: Number(next.subjectId),
                    topic_name: next.topic,
                    noi_dung: next.content,
                    giai_thich: next.explanation,
                    do_kho: next.difficulty,
                    answers: next.answers
                  };
                })
              }
              subjects={subjects}
              topics={topics}
              onAnswer={(i, patch) =>
                setDraftEditor((v) => ({
                  ...v,
                  answers: v.answers.map((a, n) => ({
                    ...a,
                    ...(n === i ? patch : {}),
                    ...(patch.correct && n !== i ? { correct: false } : {})
                  }))
                }))
              }
            />
            <div className="teacher-form-actions">
              <button type="button" className="teacher-secondary" onClick={() => setDraftEditor(null)}>
                Hủy
              </button>
              <button className="teacher-primary" disabled={busy}>
                <Save size={14} />
                {busy ? 'Đang lưu...' : 'Lưu bản nháp'}
              </button>
            </div>
          </form>
        )}

        {tab === 'questions' ? (
          <>
            <div className="question-search">
              <Search size={15} />
              <input
                aria-label="Tìm câu hỏi"
                placeholder="Tìm kiếm theo nội dung câu hỏi, đáp án, chủ đề hoặc giải thích..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {search && (
                <button type="button" className="clear-search-btn" onClick={() => setSearch('')}>
                  <X size={14} />
                </button>
              )}
            </div>
            <div className="question-list">
              {loading ? (
                <div className="teacher-empty" role="status">
                  <div className="loader" />
                  <b>Đang tải ngân hàng câu hỏi...</b>
                </div>
              ) : (
                visibleQuestions.map((row) => (
                  <article className="question-record" key={row.id}>
                    <div className="question-record-top">
                      <div className="question-badges">
                        <span className="question-subject">{row.subject_name}</span>
                        {row.topic_name && (
                          <span className="question-topic-chip">
                            <Tag size={11} /> {row.topic_name}
                          </span>
                        )}
                        <span className={`question-source-chip ${row.source === 'AI' ? 'ai' : 'manual'}`}>
                          {row.source === 'AI' ? 'AI sinh' : 'Thủ công'}
                        </span>
                      </div>
                      <div className="question-record-actions">
                        <button
                          aria-label={`Sửa câu hỏi ${row.content}`}
                          onClick={() =>
                            setEditor({
                              id: row.id,
                              subjectId: String(row.mon_id),
                              topic: row.topic_name || '',
                              content: row.content,
                              explanation: row.explanation || '',
                              difficulty: row.difficulty,
                              answers: (row.answers || []).map((a) => ({
                                ...a,
                                text: a.text || '',
                                key: a.key || '',
                                correct: Boolean(a.correct)
                              }))
                            })
                          }
                          title="Chỉnh sửa câu hỏi"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          aria-label={`Xóa câu hỏi ${row.content}`}
                          onClick={() => deleteQuestion(row)}
                          title="Xóa câu hỏi"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                    <h2>{row.content}</h2>
                    <div className="question-answer-preview">
                      {(row.answers || []).map((answer) => (
                        <span key={answer.key} className={answer.correct ? 'correct' : ''}>
                          <i>{answer.key}</i>
                          {answer.text}
                        </span>
                      ))}
                    </div>
                    {row.explanation && <p className="draft-explain">💡 Giải thích: {row.explanation}</p>}
                    <footer>
                      <span>Độ khó: {['', 'Dễ', 'Trung bình', 'Khó'][row.difficulty] || 'Trung bình'}</span>
                      <span>
                        {row.source_title
                          ? `Nguồn: ${row.source_title}${row.source_page ? ` (Tr.${row.source_page})` : ''}`
                          : `${row.answer_count} phương án`}
                      </span>
                    </footer>
                  </article>
                ))
              )}
              {!loading && !visibleQuestions.length && (
                <div className="teacher-empty">
                  <div>
                    <FileQuestion size={20} />
                  </div>
                  <b>{questions.length ? 'Không tìm thấy câu hỏi phù hợp' : 'Chưa có câu hỏi trong ngân hàng'}</b>
                  <span>
                    {questions.length
                      ? 'Thử từ khóa khác hoặc thay đổi bộ lọc môn học / chủ đề.'
                      : 'Tạo câu hỏi thủ công hoặc chuyển sang tab Duyệt câu hỏi AI để sinh câu hỏi từ tài liệu.'}
                  </span>
                </div>
              )}
            </div>
          </>
        ) : (
          <>
            <form className="ai-generate-bar" onSubmit={generateByAI}>
              <div className="ai-generate-title">
                <Sparkles size={16} />
                <div>
                  <b>Sinh câu hỏi trắc nghiệm bằng AI từ Tài liệu / Chủ đề</b>
                  <small>AI trích xuất kiến thức từ kho tài liệu học phần để tạo câu hỏi nháp kèm giải thích và nguồn</small>
                </div>
              </div>
              <div className="ai-generate-controls">
                <label>
                  Môn học
                  <select
                    required
                    value={genForm.subjectId}
                    onChange={(e) =>
                      setGenForm({ ...genForm, subjectId: e.target.value, topicId: '', documentId: '' })
                    }
                  >
                    <option value="">Chọn môn</option>
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Chủ đề (tùy chọn)
                  <select
                    value={genForm.topicId}
                    onChange={(e) => setGenForm({ ...genForm, topicId: e.target.value })}
                  >
                    <option value="">Tất cả chủ đề trong môn</option>
                    {genSubjectTopics.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Tài liệu nguồn (tùy chọn)
                  <select
                    value={genForm.documentId}
                    onChange={(e) => setGenForm({ ...genForm, documentId: e.target.value })}
                  >
                    <option value="">Tất cả tài liệu đã lập chỉ mục</option>
                    {genSubjectDocs.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.ten_tai_lieu}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Số lượng
                  <select
                    value={genForm.count}
                    onChange={(e) => setGenForm({ ...genForm, count: e.target.value })}
                  >
                    {[3, 5, 10, 15, 20].map((n) => (
                      <option key={n} value={n}>
                        {n} câu
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Mức độ
                  <select
                    value={genForm.difficulty}
                    onChange={(e) => setGenForm({ ...genForm, difficulty: e.target.value })}
                  >
                    <option value="1">Dễ</option>
                    <option value="2">Trung bình</option>
                    <option value="3">Khó</option>
                  </select>
                </label>
                <button className="teacher-primary" disabled={generating || !genForm.subjectId}>
                  <Sparkles size={14} /> {generating ? 'Đang sinh câu hỏi...' : 'Sinh câu hỏi AI'}
                </button>
              </div>
            </form>

            <div className="draft-list">
              {loading ? (
                <div className="teacher-empty" role="status">
                  <div className="loader" />
                  <b>Đang tải danh sách câu hỏi nháp AI...</b>
                </div>
              ) : (
                <>
                  {drafts.map((row) => (
                    <article className="draft-record" key={row.id}>
                      <div className="draft-record-head">
                        <div>
                          <div className="question-badges">
                            <span className="question-subject">{row.subject_name}</span>
                            {row.topic_name && (
                              <span className="question-topic-chip">
                                <Tag size={11} /> {row.topic_name}
                              </span>
                            )}
                            <span className="question-diff-chip">
                              Độ khó: {['', 'Dễ', 'Trung bình', 'Khó'][row.do_kho] || 'Trung bình'}
                            </span>
                          </div>
                          <h2>{row.noi_dung}</h2>
                        </div>
                        <span className={`draft-state ${row.trang_thai}`}>{draftStatus(row.trang_thai)}</span>
                      </div>

                      <div className="question-answer-preview">
                        {(row.answers || []).map((answer) => (
                          <span key={answer.key} className={answer.correct ? 'correct' : ''}>
                            <i>{answer.key}</i>
                            {answer.text}
                          </span>
                        ))}
                      </div>

                      {row.giai_thich && <p className="draft-explain">💡 Giải thích: {row.giai_thich}</p>}
                      {row.chunk_excerpt && (
                        <div className="draft-source-excerpt">
                          <BookOpen size={13} />
                          <span>
                            <b>Đoạn trích tài liệu:</b> “{row.chunk_excerpt}...”
                          </span>
                        </div>
                      )}

                      <footer>
                        <span>
                          📄 {row.source_title || (row.tai_lieu_id ? `Tài liệu #${row.tai_lieu_id}` : 'Kho tri thức môn học')}
                          {row.source_page ? ` · Trang/Slide ${row.source_page}` : ''}
                        </span>
                        {row.trang_thai === 'cho_duyet' ? (
                          <div className="draft-buttons">
                            <button
                              type="button"
                              className="teacher-secondary"
                              onClick={() =>
                                setDraftEditor({
                                  ...row,
                                  answers: (row.answers || []).map((a) => ({
                                    ...a,
                                    correct: Boolean(a.correct)
                                  }))
                                })
                              }
                            >
                              <Pencil size={13} /> Sửa
                            </button>
                            <button type="button" className="draft-reject" onClick={() => review(row.id, 'reject')}>
                              <X size={13} /> Từ chối
                            </button>
                            <button type="button" className="draft-approve" onClick={() => review(row.id, 'approve')}>
                              <Check size={13} /> Duyệt vào ngân hàng
                            </button>
                          </div>
                        ) : (
                          row.review_note && <small className="review-note">Ghi chú: {row.review_note}</small>
                        )}
                      </footer>
                    </article>
                  ))}
                  {!drafts.length && (
                    <div className="teacher-empty">
                      <div>
                        <CircleAlert size={20} />
                      </div>
                      <b>Chưa có câu hỏi nháp AI trong bộ lọc này</b>
                      <span>
                        Sử dụng thanh công cụ phía trên để sinh câu hỏi nháp bằng AI từ tài liệu hoặc chủ đề học phần.
                      </span>
                    </div>
                  )}
                </>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
}

function EditorHeading({ title, onClose }) {
  return (
    <div className="teacher-editor-head">
      <div>
        <span className="teacher-kicker">NGÂN HÀNG CÂU HỎI HỌC PHẦN</span>
        <h2>{title}</h2>
      </div>
      <button type="button" className="teacher-icon-button" aria-label="Đóng" onClick={onClose}>
        <X size={17} />
      </button>
    </div>
  );
}

function QuestionFields({ value, setValue, subjects, topics = [], onAnswer }) {
  const subjectTopics = topics.filter((t) => !value.subjectId || String(t.subject_id) === String(value.subjectId));
  return (
    <>
      <div className="teacher-form-grid">
        <label>
          Môn học
          <select
            required
            value={value.subjectId}
            onChange={(e) => setValue((old) => ({ ...old, subjectId: e.target.value }))}
          >
            <option value="">Chọn môn được phân công</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Chủ đề kiến thức
          <input
            list="question-topics-datalist"
            maxLength={150}
            placeholder="Chọn hoặc nhập chủ đề (VD: Mô hình OSI)"
            value={value.topic || ''}
            onChange={(e) => setValue((old) => ({ ...old, topic: e.target.value }))}
          />
          <datalist id="question-topics-datalist">
            {subjectTopics.map((t) => (
              <option key={t.id} value={t.name} />
            ))}
          </datalist>
        </label>
        <label>
          Độ khó
          <select
            value={value.difficulty}
            onChange={(e) => setValue((old) => ({ ...old, difficulty: e.target.value }))}
          >
            <option value="1">Dễ (Nhận biết)</option>
            <option value="2">Trung bình (Thông hiểu)</option>
            <option value="3">Khó (Vận dụng)</option>
          </select>
        </label>
        <label className="teacher-span-2">
          Nội dung câu hỏi
          <textarea
            required
            minLength={5}
            maxLength={5000}
            rows={3}
            placeholder="Nhập nội dung câu hỏi trắc nghiệm..."
            value={value.content}
            onChange={(e) => setValue((old) => ({ ...old, content: e.target.value }))}
          />
        </label>
      </div>
      <div className="question-form-answer-head">
        <b>Các phương án trả lời (A, B, C, D)</b>
        <span>Tích chọn đúng 1 đáp án chính xác</span>
      </div>
      <div className="answer-editor">
        {value.answers.map((answer, index) => (
          <div className="answer-edit-row" key={answer.key || index}>
            <label className="correct-select">
              <input
                type="radio"
                name="correct-answer"
                checked={Boolean(answer.correct)}
                onChange={() => onAnswer(index, { correct: true })}
              />
              {answer.key || String.fromCharCode(65 + index)}
            </label>
            <input
              required
              maxLength={2000}
              placeholder={`Nội dung đáp án ${answer.key || String.fromCharCode(65 + index)}`}
              value={answer.text || ''}
              onChange={(e) => onAnswer(index, { text: e.target.value })}
            />
          </div>
        ))}
      </div>
      <label className="draft-explanation">
        Giải thích đáp án đúng (hỗ trợ sinh viên ôn tập & đối chiếu tài liệu)
        <textarea
          rows={2}
          maxLength={5000}
          placeholder="Giải thích vì sao đáp án này đúng hoặc dẫn chiếu chương/trang tài liệu..."
          value={value.explanation || ''}
          onChange={(e) => setValue((old) => ({ ...old, explanation: e.target.value }))}
        />
      </label>
    </>
  );
}

function draftStatus(status) {
  return (
    {
      cho_duyet: 'Chờ duyệt',
      da_duyet: 'Đã duyệt',
      tu_choi: 'Đã từ chối'
    }[status] || status
  );
}
