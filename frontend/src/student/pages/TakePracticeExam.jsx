import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import {
  Loader2, Clock, Send, AlertTriangle, Play, BookOpen, X, History, Zap,
  Pause, Shuffle, LayoutGrid, Save, Flag, Type, FastForward,
  HelpCircle, RotateCcw, Infinity as InfinityIcon, Trash2, Keyboard,
} from 'lucide-react';
import { practiceExamService } from '../../services/practiceExamService';
import { useAuth } from '../../context/AuthContext';
import { fmtTime } from '../../utils/format';
import KetQua from '../components/KetQua';
import ExamQuestionForm from '../components/ExamQuestionForm';
import ExamPalette from '../components/ExamPalette';

const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

const PREF_KEY = 'ontap-prefs';
const loadPrefs = () => {
  try { return { font: 1, autoNext: false, ...JSON.parse(localStorage.getItem(PREF_KEY)) }; }
  catch { return { font: 1, autoNext: false }; }
};

function Notice({ icon: Icon, title, children, action }) {
  return (
    <div className="card p-10 text-center space-y-3 max-w-lg mx-auto">
      <Icon className="w-8 h-8 mx-auto text-slate-300" />
      <h1 className="text-base font-bold">{title}</h1>
      <p className="text-xs text-slate-500">{children}</p>
      {action}
    </div>
  );
}

const toListLink = (
  <Link to="/on-tap" className="btn-primary mx-auto w-fit">
    <BookOpen className="w-4 h-4" /> Chọn nội dung ôn tập
  </Link>
);

export default function TakePracticeExam() {
  const [params] = useSearchParams();
  const loai = params.get('loai');
  const id = params.get('id');
  const { user } = useAuth();
  const draftKey = `ontap-draft:${user?.id}:${loai}:${id}`;

  const [phase, setPhase] = useState('loading'); // loading | error | intro | doing | result
  const [error, setError] = useState('');
  const [data, setData] = useState(null);       // { meta, questions }
  const [draft, setDraft] = useState(null);     // bài làm dở trong localStorage
  const [shuffleOn, setShuffleOn] = useState(false);
  const [instantOn, setInstantOn] = useState(false); // chế độ kiểm tra từng câu ngay

  const [order, setOrder] = useState([]);       // id câu hỏi theo thứ tự hiển thị
  const [answers, setAnswers] = useState({});   // { cauhoi_id: dapan_id }
  const [instant, setInstant] = useState(false);  // đang làm ở chế độ kiểm tra ngay
  const [feedback, setFeedback] = useState({});  // { cauhoi_id: { la_dung, dapan_dung_id, giai_thich } }
  const [checking, setChecking] = useState(null); // cauhoi_id đang chờ server kiểm tra
  const [checkError, setCheckError] = useState('');
  const [idx, setIdx] = useState(0);
  const [elapsed, setElapsed] = useState(0);

  // Chức năng mới: đánh dấu xem lại, gạch đáp án, tạm dừng, cỡ chữ, tự chuyển câu
  const [flags, setFlags] = useState({});        // { cauhoi_id: true }
  const [struck, setStruck] = useState({});      // { cauhoi_id: [dapan_id, ...] }
  const [paused, setPaused] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [prefs, setPrefs] = useState(loadPrefs);
  const setPref = (k, v) => setPrefs((p) => {
    const n = { ...p, [k]: v };
    try { localStorage.setItem(PREF_KEY, JSON.stringify(n)); } catch { /* bỏ qua */ }
    return n;
  });

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [result, setResult] = useState(null);

  /* ---------- Tải đề ---------- */
  const load = useCallback(() => {
    setPhase('loading');
    setError('');
    setResult(null);
    setShuffleOn(false);
    setInstantOn(false);
    practiceExamService
      .getAttempt(loai, id)
      .then((d) => {
        setData(d);
        let saved = null;
        try { saved = JSON.parse(localStorage.getItem(draftKey)); } catch { /* bỏ qua */ }
        const ids = new Set(d.questions.map((q) => q.id));
        const hopLe =
          saved && Array.isArray(saved.order) &&
          saved.order.length === d.questions.length &&
          saved.order.every((x) => ids.has(x));
        setDraft(hopLe ? saved : null);
        setPhase('intro');
      })
      .catch((e) => { setError(e.message); setPhase('error'); });
  }, [loai, id, draftKey]);

  useEffect(() => { if (loai && id) load(); }, [load, loai, id]);

  const byId = useMemo(
    () => new Map((data?.questions || []).map((q) => [q.id, q])),
    [data]
  );

  /* ---------- Bắt đầu / tiếp tục ---------- */
  const start = () => {
    const ids = data.questions.map((q) => q.id);
    const canInstant = !!data.meta.kiem_tra_ngay;
    setCheckError('');
    setChecking(null);
    if (draft) {
      setOrder(draft.order);
      setAnswers(draft.answers || {});
      setInstant(canInstant && !!draft.instant);
      setFeedback(canInstant && draft.feedback ? draft.feedback : {});
      setIdx(Math.min(draft.idx || 0, ids.length - 1));
      setElapsed(draft.elapsed || 0);
      setFlags(draft.flags || {});
      setStruck(draft.struck || {});
    } else {
      setOrder(shuffleOn ? shuffle(ids) : ids);
      setAnswers({});
      setInstant(canInstant && instantOn);
      setFeedback({});
      setIdx(0);
      setElapsed(0);
      setFlags({});
      setStruck({});
    }
    setPaused(false);
    setPaletteOpen(false);
    setPhase('doing');
  };

  const discardDraft = () => {
    localStorage.removeItem(draftKey);
    setDraft(null);
  };

  /* ---------- Đồng hồ (đếm lên) ---------- */
  useEffect(() => {
    if (phase !== 'doing' || paused) return;
    const t = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [phase, paused]);

  /* ---------- Tự lưu nháp ---------- */
  useEffect(() => {
    if (phase !== 'doing') return;
    try {
      localStorage.setItem(
        draftKey,
        JSON.stringify({ order, answers, instant, feedback, idx, elapsed, flags, struck })
      );
    } catch { /* bỏ qua */ }
  }, [phase, order, answers, instant, feedback, idx, elapsed, flags, struck, draftKey]);

  /* ---------- Cảnh báo khi đóng/tải lại tab giữa chừng ---------- */
  useEffect(() => {
    if (phase !== 'doing') return;
    const h = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [phase]);

  /* ---------- Chọn đáp án ---------- */
  // - Chế độ thường: bấm lại để bỏ chọn, được đổi đáp án thoải mái
  // - Chế độ kiểm tra ngay: chọn là gửi lên server kiểm tra, câu đó bị khoá
  const choose = useCallback(async (qid, did) => {
    if (feedback[qid] || checking !== null) return; // đã khoá / đang chờ server

    if (!instant) {
      const bo = answers[qid] === did;
      setAnswers((a) => {
        const n = { ...a };
        if (n[qid] === did) delete n[qid];
        else n[qid] = did;
        return n;
      });
      // Tự chuyển sang câu sau (nếu bật) khi vừa chọn một đáp án
      if (prefs.autoNext && !bo) {
        const cur = order.indexOf(qid);
        setTimeout(() => setIdx((i) => (i === cur ? Math.min(i + 1, order.length - 1) : i)), 350);
      }
      return;
    }

    setCheckError('');
    setAnswers((a) => ({ ...a, [qid]: did }));
    setChecking(qid);
    try {
      const r = await practiceExamService.check({
        loai, id: Number(id), cauhoi_id: qid, dapan_id: did,
      });
      setFeedback((f) => ({ ...f, [qid]: r }));
    } catch (e) {
      // Không kiểm tra được -> bỏ chọn để thử lại, không mất các câu khác
      setAnswers((a) => { const n = { ...a }; delete n[qid]; return n; });
      setCheckError(e.message);
    } finally {
      setChecking(null);
    }
  }, [feedback, checking, instant, loai, id, answers, prefs.autoNext, order]);

  const toggleFlag = useCallback((qid) => {
    setFlags((f) => {
      const n = { ...f };
      if (n[qid]) delete n[qid]; else n[qid] = true;
      return n;
    });
  }, []);

  const toggleStrike = useCallback((qid, did) => {
    setStruck((s) => {
      const cur = s[qid] || [];
      return { ...s, [qid]: cur.includes(did) ? cur.filter((x) => x !== did) : [...cur, did] };
    });
  }, []);

  /* ---------- Phím tắt: A-D / 1-4 chọn, ← → đổi câu, F đánh dấu, P tạm dừng ---------- */
  useEffect(() => {
    if (phase !== 'doing' || confirmOpen) return;
    const h = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
      const q = byId.get(order[idx]);
      if (!q) return;
      const k = e.key.toUpperCase();
      if (k === 'P') { setPaused((p) => !p); return; }
      if (paused) return;
      if (e.key === 'ArrowRight') setIdx((i) => Math.min(i + 1, order.length - 1));
      else if (e.key === 'ArrowLeft') setIdx((i) => Math.max(i - 1, 0));
      else if (k === 'F') toggleFlag(q.id);
      else {
        const opt = q.dapan.find((d) => d.ky_tu === k) || q.dapan[Number(e.key) - 1];
        if (opt) choose(q.id, opt.id);
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [phase, confirmOpen, paused, order, idx, byId, choose, toggleFlag]);

  /* ---------- Nộp bài ---------- */
  const submit = async () => {
    setSubmitting(true);
    setSubmitError('');
    try {
      const r = await practiceExamService.submit({ loai, id: Number(id), answers, thoi_gian_giay: elapsed });
      localStorage.removeItem(draftKey);
      setResult(r);
      setConfirmOpen(false);
      setPhase('result');
    } catch (e) {
      setSubmitError(e.message); // giữ nguyên bài làm để nộp lại
    } finally {
      setSubmitting(false);
    }
  };

  /* ================= RENDER ================= */
  // Chưa chọn nội dung -> về trang "Chọn nội dung ôn tập"
  if (!loai || !id) return <Navigate to="/on-tap" replace />;

  if (phase === 'loading') {
    return <div className="flex justify-center py-20 text-slate-400"><Loader2 className="w-6 h-6 animate-spin" /></div>;
  }

  if (phase === 'error') {
    return (
      <Notice icon={AlertTriangle} title="Không thể làm bài" action={toListLink}>{error}</Notice>
    );
  }

  if (phase === 'result' && result) {
    return <KetQua result={result} onRetry={load} />;
  }

  const { meta, questions } = data;

  /* ---------- Màn giới thiệu ---------- */
  if (phase === 'intro') {
    const soDaTraLoi = draft ? Object.keys(draft.answers || {}).length : 0;
    const dem = [1, 2, 3].map((k) => questions.filter((q) => q.do_kho === k).length);
    const tong = questions.length || 1;
    return (
      <div className="max-w-2xl mx-auto slide-in">
        <div className="card overflow-hidden">
          <div className="intro-hero px-7 py-7 text-white space-y-3">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 text-[0.8125rem] font-semibold">
              <BookOpen className="w-3.5 h-3.5" /> {meta.tenmon}
            </span>
            <h1 className="text-xl font-extrabold leading-snug">{meta.title}</h1>
          </div>

          <div className="p-7 space-y-6">
            <div className="grid grid-cols-3 gap-3 text-center">
              {[
                { Icon: HelpCircle, v: questions.length, l: 'câu hỏi', c: 'text-indigo-600 bg-indigo-50' },
                { Icon: RotateCcw, v: meta.so_lan_lam, l: 'lần đã làm', c: 'text-emerald-600 bg-emerald-50' },
                { Icon: InfinityIcon, v: '∞', l: 'không giới hạn giờ', c: 'text-amber-600 bg-amber-50' },
              ].map(({ Icon, v, l, c }) => (
                <div key={l} className="p-4 rounded-2xl bg-slate-50 border border-slate-100">
                  <div className={`w-9 h-9 mx-auto mb-2 rounded-xl flex items-center justify-center ${c}`}><Icon className="w-4 h-4" /></div>
                  <div className="text-xl font-extrabold leading-none">{v}</div>
                  <div className="text-[0.75rem] text-slate-400 mt-1">{l}</div>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <div className="flex h-2 rounded-full overflow-hidden bg-slate-100">
                <div className="bg-emerald-400" style={{ width: `${(dem[0] / tong) * 100}%` }} />
                <div className="bg-amber-400" style={{ width: `${(dem[1] / tong) * 100}%` }} />
                <div className="bg-rose-400" style={{ width: `${(dem[2] / tong) * 100}%` }} />
              </div>
              <div className="flex gap-2 text-xs flex-wrap">
                <span className="badge badge-emerald">{dem[0]} dễ</span>
                <span className="badge badge-amber">{dem[1]} trung bình</span>
                <span className="badge badge-rose">{dem[2]} khó</span>
              </div>
            </div>

            {draft ? (
              <div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-100 space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-indigo-800">
                  <History className="w-4 h-4" /> Bạn có bài làm dở
                </div>
                <div className="flex items-center gap-4 text-xs text-indigo-700">
                  <span><b>{soDaTraLoi}/{questions.length}</b> câu đã chọn</span>
                  <span className="inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {fmtTime(draft.elapsed || 0)}</span>
                  {Object.keys(draft.flags || {}).length > 0 && (
                    <span className="inline-flex items-center gap-1"><Flag className="w-3.5 h-3.5" /> {Object.keys(draft.flags).length} đánh dấu</span>
                  )}
                </div>
                <div className="flex gap-2">
                  <button onClick={start} className="btn-primary text-xs !py-2"><Play className="w-3.5 h-3.5 fill-current" /> Tiếp tục làm</button>
                  <button onClick={discardDraft} className="btn-secondary text-xs !py-2"><Trash2 className="w-3.5 h-3.5" /> Làm mới</button>
                </div>
              </div>
            ) : (
              <>
                <div className="grid sm:grid-cols-2 gap-3">
                  <button type="button" onClick={() => setShuffleOn((v) => !v)} className={`toggle-card text-left ${shuffleOn ? 'on' : ''}`}>
                    <span className="switch" />
                    <span>
                      <b className="flex items-center gap-1.5 text-[0.8125rem] text-slate-800"><Shuffle className="w-3.5 h-3.5 text-indigo-500" /> Xáo trộn câu hỏi</b>
                      <span className="block text-[0.75rem] text-slate-400 mt-0.5">Thứ tự câu hỏi ngẫu nhiên mỗi lần làm.</span>
                    </span>
                  </button>
                  {meta.kiem_tra_ngay && (
                    <button type="button" onClick={() => setInstantOn((v) => !v)} className={`toggle-card text-left ${instantOn ? 'on' : ''}`}>
                      <span className="switch" />
                      <span>
                        <b className="flex items-center gap-1.5 text-[0.8125rem] text-slate-800"><Zap className="w-3.5 h-3.5 text-amber-500" /> Kiểm tra từng câu ngay</b>
                        <span className="block text-[0.75rem] text-slate-400 mt-0.5">Biết đúng/sai + giải thích ngay (chọn xong không đổi được).</span>
                      </span>
                    </button>
                  )}
                  <button type="button" onClick={() => setPref('autoNext', !prefs.autoNext)} className={`toggle-card text-left ${prefs.autoNext ? 'on' : ''}`}>
                    <span className="switch" />
                    <span>
                      <b className="flex items-center gap-1.5 text-[0.8125rem] text-slate-800"><FastForward className="w-3.5 h-3.5 text-emerald-500" /> Tự chuyển câu</b>
                      <span className="block text-[0.75rem] text-slate-400 mt-0.5">Tự sang câu sau ngay khi bạn chọn đáp án.</span>
                    </span>
                  </button>
                </div>
                <button onClick={start} className="btn-primary w-full !py-3 text-sm"><Play className="w-4 h-4 fill-current" /> Bắt đầu làm bài</button>
              </>
            )}

            <div className="flex items-start gap-2 text-[0.75rem] text-slate-400 leading-relaxed">
              <Keyboard className="w-4 h-4 shrink-0 mt-0.5" />
              <p>
                <span className="kbd">A</span>–<span className="kbd">D</span> hoặc <span className="kbd">1</span>–<span className="kbd">4</span> chọn đáp án ·{' '}
                <span className="kbd">←</span> <span className="kbd">→</span> chuyển câu · <span className="kbd">F</span> đánh dấu ·{' '}
                <span className="kbd">P</span> tạm dừng. Bài làm tự lưu nên có thể tiếp tục nếu lỡ tải lại trang.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* ---------- Màn làm bài ---------- */
  const q = byId.get(order[idx]);
  if (!q) return null;
  const total = order.length;
  const answered = Object.keys(answers).length;
  const pct = Math.round((answered / total) * 100);
  const chua = total - answered;
  const dungNgay = Object.values(feedback).filter((f) => f.la_dung).length;
  const daKiemTra = Object.keys(feedback).length;
  const flagged = order.filter((qid) => flags[qid]);
  const unanswered = order.map((qid, i) => (answers[qid] === undefined ? i : -1)).filter((i) => i >= 0);
  const stats = { answered, todo: chua, flagged: flagged.length, dung: dungNgay, daKiemTra };
  const openConfirm = () => { setSubmitError(''); setConfirmOpen(true); setPaletteOpen(false); };
  const goTo = (i) => { setIdx(i); setPaletteOpen(false); };

  const paletteProps = {
    order, idx, answers, feedback, flags, instant, stats, onGo: goTo, onSubmit: openConfirm,
  };

  return (
    <div className="w-full space-y-4">
      {/* Thanh trạng thái (dính trên cùng) */}
      <div className="exam-topbar">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold truncate">{meta.title}</span>
              <span className="hidden md:inline-flex items-center gap-1 text-[0.75rem] text-slate-400 shrink-0">
                <Save className="w-3.5 h-3.5 text-emerald-500" /> Tự động lưu
              </span>
            </div>
            <div className="flex items-center gap-3 mt-1.5">
              <span className="text-xs text-slate-500 shrink-0 tabular-nums">{answered}/{total} đã chọn</span>
              <div className="progress-track flex-1 max-w-xs !h-2"><div className="progress-fill" style={{ width: `${pct}%` }} /></div>
              <span className="text-xs text-indigo-600 font-bold tabular-nums">{pct}%</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="hidden sm:flex items-center gap-0.5 mr-1" role="group" aria-label="Cỡ chữ">
              <Type className="w-3.5 h-3.5 text-slate-400 mr-1" />
              {['A', 'A', 'A'].map((_, i) => (
                <button
                  key={i}
                  onClick={() => setPref('font', i)}
                  className={`icon-btn !w-7 !h-7 font-bold ${prefs.font === i ? 'on' : ''}`}
                  style={{ fontSize: 11 + i * 3 }}
                  title={['Chữ nhỏ', 'Chữ vừa', 'Chữ lớn'][i]}
                >A</button>
              ))}
            </div>
            <button
              onClick={() => setPref('autoNext', !prefs.autoNext)}
              className={`icon-btn hidden sm:inline-flex ${prefs.autoNext ? 'on' : ''}`}
              title={prefs.autoNext ? 'Tự chuyển câu: BẬT' : 'Tự chuyển câu: TẮT'}
            >
              <FastForward className="w-4 h-4" />
            </button>
            <div className={`timer-pill ${paused ? 'paused' : ''}`}>
              <Clock className="w-3.5 h-3.5" />
              <span className="text-sm font-mono font-bold tabular-nums">{fmtTime(elapsed)}</span>
              <button
                onClick={() => setPaused((p) => !p)}
                className="w-7 h-7 rounded-lg inline-flex items-center justify-center bg-white/70 hover:bg-white transition"
                title={paused ? 'Tiếp tục (P)' : 'Tạm dừng (P)'}
              >
                {paused ? <Play className="w-3.5 h-3.5 fill-current" /> : <Pause className="w-3.5 h-3.5 fill-current" />}
              </button>
            </div>
            <button onClick={openConfirm} className="btn-success text-xs !py-2 !px-4">
              <Send className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Nộp bài</span>
            </button>
          </div>
        </div>
      </div>

      {checkError && (
        <p className="text-xs text-rose-600 bg-rose-50 border border-rose-100 rounded-lg px-3 py-2">
          Không kiểm tra được câu này: {checkError}. Hãy chọn lại.
        </p>
      )}

      <div className="grid lg:grid-cols-[minmax(0,1fr)_300px] gap-4 items-start">
        {/* Cột trái: câu hỏi */}
        <div key={q.id} className="slide-in">
          {paused ? (
            <div className="q-card p-12 text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center">
                <Pause className="w-6 h-6" />
              </div>
              <h2 className="text-lg font-bold">Đã tạm dừng</h2>
              <p className="text-xs text-slate-500">Đồng hồ đang dừng ở <b className="font-mono">{fmtTime(elapsed)}</b>. Nội dung câu hỏi được ẩn cho đến khi bạn tiếp tục.</p>
              <button onClick={() => setPaused(false)} className="btn-primary mx-auto"><Play className="w-4 h-4 fill-current" /> Tiếp tục làm bài</button>
            </div>
          ) : (
            <ExamQuestionForm
              question={q}
              index={idx}
              total={total}
              selectedId={answers[q.id]}
              feedback={feedback[q.id] || null}
              checking={checking === q.id}
              flagged={!!flags[q.id]}
              onToggleFlag={() => toggleFlag(q.id)}
              struck={struck[q.id] || []}
              onToggleStrike={(did) => toggleStrike(q.id, did)}
              fontLevel={prefs.font}
              onChoose={(did) => choose(q.id, did)}
              onPrev={() => setIdx((i) => i - 1)}
              onNext={() => setIdx((i) => i + 1)}
              onFinish={openConfirm}
            />
          )}
        </div>

        {/* Cột phải: bảng chọn câu (desktop) */}
        <aside className="hidden lg:block card p-4 sticky top-24">
          <div className="text-xs font-bold text-slate-700 mb-3 flex items-center gap-1.5">
            <LayoutGrid className="w-4 h-4 text-indigo-500" /> Danh sách câu hỏi
          </div>
          <ExamPalette {...paletteProps} />
        </aside>
      </div>

      {/* Nút mở bảng chọn câu (mobile/tablet) */}
      <button
        onClick={() => setPaletteOpen(true)}
        className="lg:hidden fixed bottom-6 left-4 z-30 inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white border border-slate-200 text-xs font-semibold text-slate-700 shadow-lg"
      >
        <LayoutGrid className="w-4 h-4 text-indigo-600" /> Câu {idx + 1}/{total}
        {flagged.length > 0 && <span className="px-1.5 rounded-full bg-amber-100 text-amber-700 text-[0.6875rem]">{flagged.length}⚑</span>}
      </button>

      {paletteOpen && (
        <div className="lg:hidden fixed inset-0 z-[70] flex items-end bg-slate-900/40 backdrop-blur-sm" onClick={() => setPaletteOpen(false)}>
          <div className="bg-white rounded-t-3xl w-full max-h-[85vh] overflow-y-auto p-5 sheet-up" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <div className="text-sm font-bold flex items-center gap-2"><LayoutGrid className="w-4 h-4 text-indigo-500" /> Danh sách câu hỏi</div>
              <button onClick={() => setPaletteOpen(false)} className="icon-btn" aria-label="Đóng"><X className="w-4 h-4" /></button>
            </div>
            <ExamPalette {...paletteProps} />
          </div>
        </div>
      )}

      {/* Xác nhận nộp bài */}
      {confirmOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm" onClick={() => !submitting && setConfirmOpen(false)}>
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md p-6 space-y-5 slide-in" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-base font-bold">Nộp bài ôn tập?</h2>
                <p className="text-xs text-slate-400 mt-0.5">Thời gian làm bài: <b className="font-mono">{fmtTime(elapsed)}</b></p>
              </div>
              <button onClick={() => setConfirmOpen(false)} disabled={submitting} className="icon-btn" aria-label="Đóng">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-100">
                <div className="text-xl font-extrabold text-emerald-700">{answered}</div>
                <div className="text-[0.75rem] text-emerald-700/70">Đã trả lời</div>
              </div>
              <div className={`p-3 rounded-2xl border ${chua ? 'bg-rose-50 border-rose-100' : 'bg-slate-50 border-slate-100'}`}>
                <div className={`text-xl font-extrabold ${chua ? 'text-rose-600' : 'text-slate-500'}`}>{chua}</div>
                <div className="text-[0.75rem] text-slate-500">Chưa làm</div>
              </div>
              <div className="p-3 rounded-2xl bg-amber-50 border border-amber-100">
                <div className="text-xl font-extrabold text-amber-700">{flagged.length}</div>
                <div className="text-[0.75rem] text-amber-700/70">Đánh dấu</div>
              </div>
            </div>

            {chua > 0 && (
              <div className="p-3 rounded-2xl bg-amber-50 border border-amber-100 text-xs text-amber-800 space-y-2">
                <div className="flex items-center gap-2 font-semibold">
                  <AlertTriangle className="w-4 h-4 shrink-0" /> Còn {chua} câu chưa trả lời (tính là sai). Bấm để nhảy tới câu:
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {unanswered.slice(0, 30).map((i) => (
                    <button key={i} onClick={() => { setIdx(i); setConfirmOpen(false); }} className="min-w-[2rem] h-7 px-2 rounded-lg bg-white border border-amber-200 font-bold hover:bg-amber-100">
                      {i + 1}
                    </button>
                  ))}
                  {unanswered.length > 30 && <span className="self-center">… +{unanswered.length - 30}</span>}
                </div>
              </div>
            )}

            {flagged.length > 0 && (
              <div className="text-xs text-slate-600 space-y-2">
                <div className="flex items-center gap-1.5 font-semibold"><Flag className="w-3.5 h-3.5 text-amber-500 fill-amber-400" /> Câu bạn đã đánh dấu xem lại:</div>
                <div className="flex flex-wrap gap-1.5">
                  {flagged.map((qid) => {
                    const i = order.indexOf(qid);
                    return (
                      <button key={qid} onClick={() => { setIdx(i); setConfirmOpen(false); }} className="min-w-[2rem] h-7 px-2 rounded-lg bg-white border border-slate-200 font-bold hover:border-amber-300">
                        {i + 1}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {submitError && <p className="text-xs text-rose-600 bg-rose-50 border border-rose-100 rounded-lg px-3 py-2">{submitError}</p>}

            <div className="flex gap-2 justify-end">
              <button onClick={() => setConfirmOpen(false)} disabled={submitting} className="btn-secondary text-xs">Làm tiếp</button>
              <button onClick={submit} disabled={submitting} className="btn-success text-xs">
                {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />} Nộp bài
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
