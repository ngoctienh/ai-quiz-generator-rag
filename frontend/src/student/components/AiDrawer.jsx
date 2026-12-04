import { useCallback, useEffect, useRef, useState } from 'react';
import { Bot, BookOpen, FileText, RotateCcw, Send, Sparkles, Wrench, X } from 'lucide-react';
import { request } from '../../utils/http';

const WELCOME =
  'Chào bạn! Mình là Trợ lý AI Agent của EduSmart. Bạn có thể hỏi kiến thức trong giáo trình, xem điểm yếu hiện tại, nhờ lập lộ trình ôn tập, hoặc bấm "Hỏi AI giải thích" ở các câu làm sai.';

const QUICK = [
  'Mình đang yếu phần nào ở môn này?',
  'Lập kế hoạch ôn tập môn này giúp mình',
  'Tóm tắt nội dung chính của môn học',
];

const TOOL_LABELS = {
  TRA_CUU_TAI_LIEU: 'Tra cứu giáo trình RAG',
  TRA_CUU_KET_QUA_HOC_TAP: 'Phân tích lịch sử làm bài',
  LAP_KE_HOACH: 'Lưu kế hoạch ôn tập',
  GIAI_THICH_DAP_AN: 'Đối chiếu đáp án câu hỏi',
  SINH_CAU_HOI: 'Sinh câu hỏi luyện tập',
};

export default function AiDrawer() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [subjects, setSubjects] = useState([]);
  const [subjectId, setSubjectId] = useState('');
  const [documents, setDocuments] = useState([]);
  const [documentId, setDocumentId] = useState('');
  const [msgs, setMsgs] = useState([{ from: 'ai', text: WELCOME, citations: [] }]);
  const [busy, setBusy] = useState(false);
  const [loadingHist, setLoadingHist] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef(null);
  const requestRef = useRef(0);
  const msgsRef = useRef(msgs);
  const subjectsRef = useRef(subjects);
  const pendingExplainRef = useRef(null);

  msgsRef.current = msgs;
  subjectsRef.current = subjects;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [msgs, busy, open]);

  // Tải danh sách môn học được phân quyền
  useEffect(() => {
    let active = true;
    request('/ai/subjects')
      .then((result) => {
        if (!active) return;
        const list = result.items || [];
        setSubjects(list);
        setSubjectId((old) => old || (list[0] ? String(list[0].id) : ''));
      })
      .catch((err) => active && setError(err.message));
    return () => {
      active = false;
      requestRef.current += 1;
    };
  }, []);

  // Tải danh sách tài liệu & lịch sử hội thoại khi đổi môn học
  const loadSubjectContext = useCallback(async (sid) => {
    if (!sid) return;
    setLoadingHist(true);
    try {
      const [docRes, histRes] = await Promise.all([
        request(`/ai/documents?subjectId=${sid}`).catch(() => ({ items: [] })),
        request(`/ai/history?subjectId=${sid}`).catch(() => ({ messages: [] })),
      ]);
      setDocuments(docRes.items || []);
      setDocumentId('');
      const savedMsgs = histRes.messages || [];
      setMsgs(
        savedMsgs.length
          ? [{ from: 'ai', text: WELCOME, citations: [] }, ...savedMsgs]
          : [{ from: 'ai', text: WELCOME, citations: [] }]
      );
    } finally {
      setLoadingHist(false);
    }
  }, []);

  useEffect(() => {
    if (!subjectId) return;
    loadSubjectContext(subjectId);
  }, [subjectId, loadSubjectContext]);

  const sendCore = useCallback(async ({ questionText, targetSubjectId, targetDocId = '', explainContext = null }) => {
    const question = String(questionText || '').trim();
    if (!question) return;
    const sid = String(targetSubjectId || subjectId || '');
    if (!sid) {
      setError('Bạn chưa có môn học được phân công.');
      return;
    }

    const history = msgsRef.current
      .filter((m) => m.from === 'user' || (m.from === 'ai' && m.context))
      .slice(-8)
      .map((m) => ({ role: m.from === 'ai' ? 'assistant' : 'user', content: m.text }));

    const seq = ++requestRef.current;
    setMsgs((list) => [...list, { from: 'user', text: question }]);
    setText('');
    setBusy(true);
    setError('');

    try {
      const payload = {
        subjectId: Number(sid),
        question,
        history,
      };
      if (targetDocId) payload.documentIds = [Number(targetDocId)];
      if (explainContext) payload.explainContext = explainContext;

      const data = await request('/ai/chat', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (seq !== requestRef.current) return;
      setMsgs((list) => [
        ...list,
        {
          from: 'ai',
          text: data.answer || 'Chưa có câu trả lời.',
          citations: data.citations || [],
          toolsUsed: data.toolsUsed || [],
          context: true,
        },
      ]);
    } catch (err) {
      if (seq === requestRef.current) setError(err.message);
    } finally {
      if (seq === requestRef.current) setBusy(false);
    }
  }, [subjectId]);

  // Lắng nghe sự kiện "Hỏi AI giải thích câu hỏi" từ trang Kết quả (KetQua.jsx)
  useEffect(() => {
    const onAskAi = (ev) => {
      const detail = ev.detail || {};
      setOpen(true);
      let resolvedId = detail.subjectId ? String(detail.subjectId) : '';
      if (!resolvedId && detail.subjectName && subjectsRef.current.length) {
        const found = subjectsRef.current.find(
          (s) => s.name?.trim().toLowerCase() === detail.subjectName.trim().toLowerCase()
        );
        if (found) resolvedId = String(found.id);
      }
      const targetSid = resolvedId || subjectId || (subjectsRef.current[0] ? String(subjectsRef.current[0].id) : '');
      if (!targetSid) return;

      if (targetSid !== subjectId) {
        pendingExplainRef.current = {
          questionText: detail.question,
          targetSubjectId: targetSid,
          explainContext: detail.explainContext || null,
        };
        setSubjectId(targetSid);
      } else {
        sendCore({
          questionText: detail.question,
          targetSubjectId: targetSid,
          targetDocId: '',
          explainContext: detail.explainContext || null,
        });
      }
    };
    window.addEventListener('edusmart:ask-ai', onAskAi);
    return () => window.removeEventListener('edusmart:ask-ai', onAskAi);
  }, [subjectId, sendCore]);

  useEffect(() => {
    if (!loadingHist && pendingExplainRef.current && pendingExplainRef.current.targetSubjectId === subjectId) {
      const task = pendingExplainRef.current;
      pendingExplainRef.current = null;
      sendCore(task);
    }
  }, [loadingHist, subjectId, sendCore]);

  const changeSubject = (value) => {
    requestRef.current += 1;
    setSubjectId(value);
    setBusy(false);
    setError('');
  };

  const clearHistory = async () => {
    if (!subjectId || busy) return;
    try {
      await request(`/ai/history?subjectId=${subjectId}`, { method: 'DELETE' });
      setMsgs([{ from: 'ai', text: WELCOME, citations: [] }]);
      setError('');
    } catch (err) {
      setError(err.message);
    }
  };

  const send = (value = text) => {
    if (busy) return;
    sendCore({
      questionText: value,
      targetSubjectId: subjectId,
      targetDocId: documentId,
    });
  };

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="fixed bottom-6 right-6 flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-full shadow-lg shadow-indigo-600/30 z-40 transition hover:scale-105 no-print"
      >
        <Sparkles className="w-4 h-4" />
        <span>Hỏi Trợ Lý AI</span>
      </button>

      {open && (
        <div
          onClick={() => setOpen(false)}
          className="fixed inset-0 bg-slate-900/20 z-40 backdrop-blur-sm no-print"
        />
      )}

      <aside
        aria-hidden={!open}
        className={`fixed top-0 right-0 h-full w-full sm:w-[26rem] bg-white border-l border-slate-200 z-50 flex flex-col shadow-2xl transition-transform duration-300 no-print ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {/* Header */}
        <div className="h-14 flex items-center justify-between px-4 border-b border-slate-200 bg-slate-50/80">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-indigo-600 flex items-center justify-center">
              <Bot className="w-4 h-4 text-white" />
            </div>
            <div>
              <div className="text-xs font-bold text-slate-900">Trợ Lý AI Agent & RAG</div>
              <div className="text-[0.72rem] text-slate-400">Gemini File Search • Cá nhân hóa học tập</div>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={clearHistory}
              disabled={busy || !subjectId}
              title="Làm mới hội thoại môn này"
              className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-slate-200/70 disabled:opacity-40"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setOpen(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-200"
              aria-label="Đóng"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Bộ lọc Môn học & Giáo trình */}
        <div className="p-3 border-b border-slate-100 space-y-2 bg-white">
          <div className="grid grid-cols-1 gap-2">
            <div>
              <label htmlFor="ai-chat-subject" className="block mb-1 text-[0.72rem] font-semibold text-slate-600">
                Môn học
              </label>
              <select
                id="ai-chat-subject"
                value={subjectId}
                onChange={(e) => changeSubject(e.target.value)}
                className="w-full p-2 rounded-lg border border-slate-200 text-xs bg-white"
              >
                {!subjects.length && <option value="">Chưa có môn học</option>}
                {subjects.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="ai-chat-doc" className="block mb-1 text-[0.72rem] font-semibold text-slate-600">
                Phạm vi giáo trình ({documents.length} tài liệu đã lập chỉ mục)
              </label>
              <select
                id="ai-chat-doc"
                value={documentId}
                onChange={(e) => setDocumentId(e.target.value)}
                className="w-full p-1.5 rounded-lg border border-slate-200 text-xs bg-slate-50/70"
              >
                <option value="">Tất cả giáo trình của môn học</option>
                {documents.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.title}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Danh sách tin nhắn */}
        <div className="flex-1 p-4 space-y-4 overflow-y-auto bg-[#fafbfc] text-xs" aria-live="polite">
          {loadingHist && (
            <p className="text-center text-slate-400 py-2">Đang đồng bộ lịch sử hội thoại...</p>
          )}

          {msgs.map((m, i) =>
            m.from === 'ai' ? (
              <div key={i} className="flex items-start gap-2.5">
                <div className="w-6 h-6 rounded-lg bg-indigo-100 flex items-center justify-center shrink-0 mt-0.5">
                  <Sparkles className="w-3 h-3 text-indigo-600" />
                </div>
                <div className="max-w-[90%] space-y-1.5">
                  {m.toolsUsed?.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {m.toolsUsed.map((t, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-violet-50 text-violet-700 border border-violet-200/80 text-[0.68rem] font-medium"
                        >
                          <Wrench className="w-2.5 h-2.5" />
                          {TOOL_LABELS[t] || t}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="chat-bubble-ai whitespace-pre-wrap leading-relaxed">{m.text}</div>

                  {m.citations?.length > 0 && (
                    <div className="p-2.5 rounded-xl border border-indigo-100 bg-indigo-50/80 text-indigo-900 space-y-1.5">
                      <div className="font-bold flex items-center gap-1.5 text-[0.72rem] text-indigo-700">
                        <BookOpen className="w-3.5 h-3.5" /> Nguồn trích dẫn từ giáo trình:
                      </div>
                      {m.citations.map((c, j) => (
                        <details key={j} className="group rounded-lg bg-white/80 border border-indigo-100/80 px-2.5 py-1.5">
                          <summary className="cursor-pointer font-medium text-[0.74rem] flex items-center gap-1.5">
                            <FileText className="w-3 h-3 text-indigo-500 shrink-0" />
                            <span>
                              {j + 1}. {c.title || 'Tài liệu học phần'}
                              {c.page ? ` — Trang ${c.page}` : ''}
                            </span>
                          </summary>
                          {c.snippet && (
                            <p className="mt-1.5 pt-1.5 border-t border-indigo-100 text-[0.7rem] text-slate-600 italic leading-relaxed">
                              “{c.snippet}…”
                            </p>
                          )}
                        </details>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div key={i} className="flex justify-end">
                <div className="chat-bubble-user max-w-[85%] whitespace-pre-wrap">{m.text}</div>
              </div>
            )
          )}

          {busy && (
            <p className="text-indigo-600 ml-8 animate-pulse">
              AI Agent đang phối hợp công cụ & tra cứu giáo trình Gemini...
            </p>
          )}
          {error && (
            <div role="alert" className="rounded-lg bg-red-50 text-red-700 border border-red-200 p-2">
              {error}
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Gợi ý nhanh */}
        <div className="px-3.5 py-2 border-t border-slate-100 flex gap-1.5 overflow-x-auto text-[0.76rem] bg-white">
          {QUICK.map((q) => (
            <button
              key={q}
              disabled={busy || !subjectId}
              onClick={() => send(q)}
              className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 hover:bg-indigo-50 hover:text-indigo-600 shrink-0 transition disabled:opacity-50"
            >
              {q}
            </button>
          ))}
        </div>

        {/* Ô nhập câu hỏi */}
        <div className="p-3.5 border-t border-slate-200 bg-white">
          <div className="relative">
            <textarea
              rows={2}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
              placeholder="Hỏi kiến thức giáo trình, điểm yếu hoặc lộ trình ôn tập..."
              maxLength={4000}
              className="w-full text-xs rounded-xl p-3 pr-10 border border-slate-200 focus:outline-none focus:border-indigo-500 resize-none"
            />
            <button
              onClick={() => send()}
              disabled={busy || !subjectId || !text.trim()}
              className="absolute right-2.5 bottom-3 p-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg disabled:opacity-50"
              aria-label="Gửi"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
