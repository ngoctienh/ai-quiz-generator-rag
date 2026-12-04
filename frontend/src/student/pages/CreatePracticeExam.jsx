import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, ArrowUp, ArrowDown, Loader2, Search, Shuffle, Lock, FilePlus2, PenLine, Plus,
  Trash2, Pencil, CheckCircle2, X, Circle, ListChecks, AlertTriangle, BookOpen, ClipboardList, Eye,
  Database, ListFilter, Sparkles, ChevronDown, Copy, ClipboardPaste, GripVertical, RotateCcw, Save,
  Wand2, Clock, Layers, Upload, ArrowUpDown, Undo2, Info, Check,
} from 'lucide-react';
import { studentService } from '../../services/studentService';
import { practiceExamService } from '../../services/practiceExamService';
import { request } from '../../utils/http';
import { deOnTapService } from '../../services/deOnTapService';
import { useAuth } from '../../context/AuthContext';
import { DO_KHO } from '../../utils/format';
import { parseQuestions, SAMPLE_TEXT } from '../../utils/parseQuestions';
import {
  Stepper, HeroStat, Panel, Label, Tick, OptionList, StackBar, LETTERS,
} from '../components/createExam/ui';

const MAX_CAU = 100; // khớp giới hạn ở backend
const MAX_LEN = 255; // nội dung câu hỏi / đáp án (khớp backend)
const MIN_DA = 2;
const MAX_DA = 6;
const PHUT_MOI_CAU = 1; // ước tính thời gian làm bài

const STEPS = [
  { n: 1, title: 'Thông tin', sub: 'Tên đề & môn học' },
  { n: 2, title: 'Câu hỏi', sub: 'Chọn, soạn hoặc nhập nhanh' },
  { n: 3, title: 'Xem lại', sub: 'Sắp xếp & tạo đề' },
];

const LEVEL_BAR = { 1: 'bg-emerald-400', 2: 'bg-amber-400', 3: 'bg-rose-400' };

const emptyDraft = (doKho = 1) => ({
  nd: '',
  do_kho: doKho,
  giai_thich: '',
  dapan: [{ ndda: '', la_dung: true }, { ndda: '', la_dung: false }, { ndda: '', la_dung: false }, { ndda: '', la_dung: false }],
});

// Kiểm tra 1 câu tự soạn; trả về thông báo lỗi hoặc '' nếu hợp lệ
const validateDraft = (d) => {
  if (!d.nd.trim()) return 'Vui lòng nhập nội dung câu hỏi';
  const filled = d.dapan.filter((x) => x.ndda.trim());
  if (filled.length < MIN_DA) return `Cần nhập ít nhất ${MIN_DA} đáp án`;
  const lower = filled.map((x) => x.ndda.trim().toLowerCase());
  if (new Set(lower).size !== lower.length) return 'Các đáp án không được trùng nhau';
  if (filled.filter((x) => x.la_dung).length !== 1) return 'Hãy chọn 1 đáp án đúng (bấm vào chữ cái bên trái đáp án đã nhập)';
  return '';
};

const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

const newKey = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const norm = (s) => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();
const fmtMinutes = (n) => (n < 60 ? `${n} phút` : `${Math.floor(n / 60)} giờ ${n % 60 ? `${n % 60} phút` : ''}`.trim());
const hhmm = (d) => d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

/* ───────────── Trang chính ───────────── */

// Sinh viên tự tạo đề ôn tập theo 3 bước: Thông tin -> Câu hỏi -> Xem lại & tạo.
// Đề chỉ gắn với tài khoản đang đăng nhập (xem ở Chọn nội dung ôn tập › tab "Đề của tôi").
// Chức năng: chọn từ ngân hàng (lọc, xem đáp án, chọn ngẫu nhiên theo số lượng / độ khó), tự soạn
// (xem trước, xáo đáp án, mẫu Đúng/Sai), nhập nhanh từ văn bản, sắp xếp thứ tự câu (kéo thả, xáo trộn,
// theo độ khó, theo chủ đề), thống kê đề, tự lưu nháp.
export default function CreatePracticeExam() {
  const navigate = useNavigate();
  const { user } = useAuth() || {};
  const topRef = useRef(null);
  const draftKey = `tao_de_nhap:${user?.id ?? 'anon'}`;

  const [step, setStep] = useState(1);
  const [maxStep, setMaxStep] = useState(1);
  const [tab, setTab] = useState('bank'); // 'bank' | 'custom' | 'import' | 'ai'

  // Bước 1
  const [ten, setTen] = useState('');
  const [moTa, setMoTa] = useState('');
  const [monList, setMonList] = useState([]);
  const [monId, setMonId] = useState('');
  const [monQ, setMonQ] = useState('');

  // Bước 2 - ngân hàng
  const [chuongList, setChuongList] = useState([]);
  const [chuongId, setChuongId] = useState('');
  const [doKho, setDoKho] = useState('');
  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [questions, setQuestions] = useState([]);
  const [loadingQ, setLoadingQ] = useState(false);
  const [selected, setSelected] = useState(() => new Map()); // id -> câu hỏi (giữ khi đổi bộ lọc)
  const [onlySelected, setOnlySelected] = useState(false);
  const [expanded, setExpanded] = useState(() => new Set()); // khoá câu đang mở xem đáp án
  const [randMode, setRandMode] = useState('n'); // 'n' | 'level'
  const [randomN, setRandomN] = useState(10);
  const [randLevels, setRandLevels] = useState({ 1: 4, 2: 4, 3: 2 });
  const [randKeep, setRandKeep] = useState(false); // giữ các câu đã chọn, chỉ bổ sung thêm

  // Bước 2 - tự soạn: customs = đã thêm vào đề, draft = câu đang soạn
  const [customs, setCustoms] = useState([]);
  const [draft, setDraft] = useState(() => emptyDraft());
  const [draftError, setDraftError] = useState('');
  const [editingKey, setEditingKey] = useState(null);

  // Bước 2 - nhập nhanh
  const [importText, setImportText] = useState('');
  const [importLevel, setImportLevel] = useState(1);

  // Gemini File Search - chọn giáo trình đã lập chỉ mục thuộc môn học hiện tại.
  const [aiDocuments, setAiDocuments] = useState([]);
  const [aiDocumentId, setAiDocumentId] = useState('');
  const [aiCount, setAiCount] = useState(5);
  const [aiDifficulty, setAiDifficulty] = useState(2);
  const [aiGenerating, setAiGenerating] = useState(false);

  // Bước 3 - thứ tự câu trong đề: mảng khoá 'b:<id>' (ngân hàng) | 'c:<key>' (tự soạn)
  const [order, setOrder] = useState([]);
  const [undoOrder, setUndoOrder] = useState(null);
  const [dragKey, setDragKey] = useState(null);
  const [overKey, setOverKey] = useState(null);

  // Lưu nháp tự động
  const [pendingDraft, setPendingDraft] = useState(null);
  const [savedAt, setSavedAt] = useState(null);
  const submittedRef = useRef(false);
  const keepSelRef = useRef(false);

  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null); // { text, tone }
  const noticeTimer = useRef(null);
  const [submitting, setSubmitting] = useState(false);

  const flash = (text, tone = 'ok') => {
    setNotice({ text, tone });
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 4200);
  };
  useEffect(() => () => clearTimeout(noticeTimer.current), []);

  // Danh sách môn; mặc định chọn môn đầu tiên
  useEffect(() => {
    studentService.monList()
      .then((r) => { setMonList(r); if (r.length) setMonId(String(r[0].id)); })
      .catch((e) => setError(e.message));
  }, []);

  // Có bản nháp cũ không?
  useEffect(() => {
    try {
      const raw = localStorage.getItem(draftKey);
      if (!raw) return;
      const d = JSON.parse(raw);
      const n = (d.selected?.length || 0) + (d.customs?.length || 0);
      if (d && (n > 0 || (d.ten || '').trim())) setPendingDraft(d);
    } catch { /* bản nháp hỏng -> bỏ qua */ }
  }, [draftKey]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q), 300);
    return () => clearTimeout(t);
  }, [q]);

  // Đổi môn: nạp chủ đề của môn, bỏ chọn các câu cũ (đề chỉ thuộc 1 môn)
  useEffect(() => {
    setChuongId('');
    if (keepSelRef.current) keepSelRef.current = false; // vừa khôi phục bản nháp -> giữ câu đã chọn
    else setSelected(new Map());
    setChuongList([]);
    if (!monId) return;
    practiceExamService.list({ monId }).then((r) => setChuongList(r.chuong)).catch(() => {});
  }, [monId]);

  useEffect(() => {
    if (!monId) return undefined;
    let cancelled = false;
    setAiDocuments([]);
    setAiDocumentId('');
    request(`/ai/documents?subjectId=${encodeURIComponent(monId)}`)
      .then((res) => {
        if (cancelled) return;
        setAiDocuments(res.items || []);
        if (res.items?.length) setAiDocumentId(String(res.items[0].id));
      }).catch(() => {});
    return () => { cancelled = true; };
  }, [monId]);

  const generateWithGemini = async () => {
    if (!aiDocumentId) return setError('Môn học chưa có tài liệu Gemini RAG để tạo câu hỏi.');
    if (total >= MAX_CAU) return setError(`Đề đã đủ giới hạn ${MAX_CAU} câu.`);
    setAiGenerating(true);
    setError('');
    try {
      const data = await request('/ai/generate-questions', {
        method: 'POST', body: JSON.stringify({
          subjectId: Number(monId), documentId: Number(aiDocumentId),
          count: Math.min(Number(aiCount), MAX_CAU - total), difficulty: Number(aiDifficulty),
        }),
      });
      const current = new Set([...customs.map((c) => norm(c.nd)), ...[...selected.values()].map((c) => norm(c.nd))]);
      const additions = [];
      for (const q of data.questions || []) {
        const nd = String(q.content || '').trim();
        const dapan = (q.answers || []).map((a) => ({ ndda: String(a.text || '').trim(), la_dung: a.correct === true }));
        const item = { key: newKey(), nd, do_kho: Number(q.difficulty) || aiDifficulty,
          giai_thich: String(q.explanation || '').trim().slice(0, 1000), dapan };
        if (nd.length > MAX_LEN || !nd || validateDraft(item) || current.has(norm(nd))) continue;
        additions.push(item);
        current.add(norm(nd));
      }
      if (!additions.length) throw new Error('Gemini không tạo được câu hỏi hợp lệ hoặc câu hỏi đã tồn tại trong đề.');
      setCustoms((old) => [...old, ...additions].slice(0, MAX_CAU - selected.size));
      flash(`Gemini đã thêm ${additions.length} câu vào đề. Vui lòng xem lại đáp án và giải thích.`);
    } catch (e) { setError(e.message); }
    finally { setAiGenerating(false); }
  };

  // Nạp câu hỏi theo bộ lọc
  useEffect(() => {
    if (!monId) return undefined;
    let cancelled = false;
    setLoadingQ(true);
    deOnTapService
      .questions({ monId, chuongId, doKho, q: debouncedQ })
      .then((r) => !cancelled && setQuestions(r))
      .catch((e) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoadingQ(false));
    return () => { cancelled = true; };
  }, [monId, chuongId, doKho, debouncedQ]);

  // Giữ `order` khớp với các câu đang có: bỏ câu đã xoá, thêm câu mới vào cuối
  useEffect(() => {
    setOrder((cur) => {
      const valid = [...selected.keys()].map((id) => `b:${id}`).concat(customs.map((c) => `c:${c.key}`));
      const vset = new Set(valid);
      const kept = cur.filter((k) => vset.has(k));
      const kset = new Set(kept);
      const added = valid.filter((k) => !kset.has(k));
      return added.length || kept.length !== cur.length ? [...kept, ...added] : cur;
    });
  }, [selected, customs]);

  const total = selected.size + customs.length;
  const bankLimit = MAX_CAU - customs.length; // chỗ còn lại cho câu chọn từ ngân hàng
  const allShownSelected = useMemo(
    () => questions.length > 0 && questions.every((x) => selected.has(x.id)),
    [questions, selected]
  );
  const draftDirty = !!(draft.nd.trim() || draft.giai_thich.trim() || draft.dapan.some((o) => o.ndda.trim()));
  const monName = monList.find((m) => String(m.id) === String(monId))?.tenmon || '—';
  const levelCount = useMemo(() => {
    const c = { 1: 0, 2: 0, 3: 0 };
    questions.forEach((x) => { if (c[x.do_kho] !== undefined) c[x.do_kho] += 1; });
    return c;
  }, [questions]);

  // Các câu trong đề theo đúng thứ tự `order`
  const items = useMemo(() => {
    const cmap = new Map(customs.map((c) => [c.key, c]));
    return order.map((k) => {
      if (k.startsWith('b:')) {
        const x = selected.get(Number(k.slice(2)));
        return x ? { key: k, src: 'bank', q: x } : null;
      }
      const c = cmap.get(k.slice(2));
      return c ? { key: k, src: 'custom', q: c } : null;
    }).filter(Boolean);
  }, [order, selected, customs]);

  // Thống kê đề (bước xem lại)
  const dist = useMemo(() => {
    const d = { 1: 0, 2: 0, 3: 0 };
    [...selected.values(), ...customs].forEach((x) => { if (d[x.do_kho] !== undefined) d[x.do_kho] += 1; });
    return d;
  }, [selected, customs]);
  const topics = useMemo(() => {
    const m = new Map();
    [...selected.values()].forEach((x) => {
      const k = x.ten_chuong || 'Chưa phân chủ đề';
      m.set(k, (m.get(k) || 0) + 1);
    });
    if (customs.length) m.set('Câu bạn tự soạn', (m.get('Câu bạn tự soạn') || 0) + customs.length);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [selected, customs]);
  const minutes = Math.max(1, Math.round(total * PHUT_MOI_CAU));

  /* ---- Lưu nháp tự động (localStorage, riêng từng tài khoản) ---- */
  useEffect(() => {
    if (pendingDraft || submittedRef.current || !monId) return undefined;
    if (!ten.trim() && !moTa.trim() && !total) return undefined;
    const t = setTimeout(() => {
      try {
        localStorage.setItem(draftKey, JSON.stringify({
          ten, moTa, monId, selected: [...selected.values()], customs, order, savedAt: Date.now(),
        }));
        setSavedAt(new Date());
      } catch { /* hết dung lượng / chế độ riêng tư -> bỏ qua */ }
    }, 700);
    return () => clearTimeout(t);
  }, [ten, moTa, monId, selected, customs, order, pendingDraft, draftKey, total]);

  const restoreDraft = () => {
    const d = pendingDraft;
    setPendingDraft(null);
    if (!d || !monList.some((m) => String(m.id) === String(d.monId))) {
      flash('Môn học trong bản nháp không còn khả dụng', 'warn');
      return;
    }
    if (String(d.monId) !== String(monId)) keepSelRef.current = true;
    setMonId(String(d.monId));
    setTen(d.ten || '');
    setMoTa(d.moTa || '');
    setSelected(new Map((d.selected || []).map((x) => [x.id, x])));
    setCustoms(d.customs || []);
    setOrder(d.order || []);
    flash('Đã khôi phục bản nháp');
  };
  const discardDraft = () => {
    try { localStorage.removeItem(draftKey); } catch { /* bỏ qua */ }
    setPendingDraft(null);
  };

  /* ---- Điều hướng giữa các bước ---- */
  const validateStep = (s) => {
    if (s === 1) {
      if (!ten.trim()) return 'Vui lòng nhập tên đề';
      if (!monId) return 'Vui lòng chọn môn học';
    }
    if (s === 2) {
      if (draftDirty) return editingKey
        ? 'Bạn đang sửa dở một câu — bấm "Lưu thay đổi" (hoặc "Huỷ sửa") rồi tiếp tục.'
        : 'Bạn còn câu đang soạn chưa thêm vào đề — bấm "Thêm câu hỏi vào đề" (hoặc xoá nội dung) rồi tiếp tục.';
      if (total === 0) return 'Vui lòng chọn, tự soạn hoặc nhập ít nhất 1 câu hỏi';
    }
    return '';
  };

  const goTo = (n) => {
    setError('');
    if (n > step) {
      for (let s = step; s < n; s++) {
        const err = validateStep(s);
        if (err) { setError(err); return; }
      }
    }
    setStep(n);
    setMaxStep((m) => Math.max(m, n));
    topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  /* ---- Chọn câu từ ngân hàng ---- */
  const changeMon = (id) => {
    if (id === monId) return;
    if ((selected.size > 0 || customs.length > 0)
        && !window.confirm('Đổi môn sẽ bỏ các câu đã chọn từ ngân hàng và các câu tự soạn đang có trong đề. Tiếp tục?')) return;
    setCustoms([]);
    setEditingKey(null);
    setDraft(emptyDraft());
    setMonId(id);
  };

  const toggle = (x) => {
    setError('');
    if (selected.has(x.id)) {
      setSelected((cur) => { const n = new Map(cur); n.delete(x.id); return n; });
      return;
    }
    if (selected.size >= bankLimit) return setError(`Mỗi đề tối đa ${MAX_CAU} câu (gồm cả câu tự soạn)`);
    setSelected((cur) => new Map(cur).set(x.id, x));
  };

  const toggleAllShown = () => {
    setError('');
    const next = new Map(selected);
    if (allShownSelected) {
      questions.forEach((x) => next.delete(x.id));
    } else {
      for (const x of questions) {
        if (next.size >= bankLimit) { setError(`Mỗi đề tối đa ${MAX_CAU} câu (gồm cả câu tự soạn)`); break; }
        next.set(x.id, x);
      }
    }
    setSelected(next);
  };

  const toggleExpand = (key) => setExpanded((cur) => {
    const n = new Set(cur);
    if (n.has(key)) n.delete(key); else n.add(key);
    return n;
  });

  // Chọn ngẫu nhiên từ danh sách đang lọc: theo số lượng hoặc theo từng mức độ khó
  const pickRandom = () => {
    setError('');
    const base = randKeep ? new Map(selected) : new Map();
    const room = bankLimit - base.size;
    const pool = questions.filter((x) => !base.has(x.id));
    if (room <= 0) return setError(`Mỗi đề tối đa ${MAX_CAU} câu (gồm cả câu tự soạn)`);
    if (!pool.length) return flash('Không còn câu nào để chọn thêm trong danh sách đang lọc', 'warn');

    let picked = [];
    let shortage = '';
    if (randMode === 'n') {
      const n = Math.min(Math.max(1, Number(randomN) || 1), room, pool.length);
      picked = shuffle(pool).slice(0, n);
      if (Number(randomN) > n) shortage = `Chỉ chọn được ${n} câu (danh sách/giới hạn không đủ)`;
    } else {
      const miss = [];
      Object.keys(DO_KHO).forEach((k) => {
        const want = Math.max(0, Number(randLevels[k]) || 0);
        const avail = shuffle(pool.filter((x) => Number(x.do_kho) === Number(k)));
        if (want > avail.length) miss.push(`${DO_KHO[k].label}: ${avail.length}/${want}`);
        picked.push(...avail.slice(0, want));
      });
      if (picked.length > room) picked = shuffle(picked).slice(0, room);
      if (miss.length) shortage = `Không đủ câu — ${miss.join(', ')}`;
    }
    if (!picked.length) return flash('Không có câu nào phù hợp để chọn', 'warn');
    picked.forEach((x) => base.set(x.id, x));
    setSelected(base);
    flash(shortage || `Đã chọn ngẫu nhiên ${picked.length} câu`, shortage ? 'warn' : 'ok');
  };

  /* ---- Tự soạn câu hỏi ---- */
  const setDraftField = (k, v) => { setDraftError(''); setDraft((d) => ({ ...d, [k]: v })); };
  const setOption = (i, v) => {
    setDraftError('');
    setDraft((d) => ({ ...d, dapan: d.dapan.map((o, j) => (j === i ? { ...o, ndda: v } : o)) }));
  };
  const setCorrect = (i) => {
    setDraftError('');
    setDraft((d) => ({ ...d, dapan: d.dapan.map((o, j) => ({ ...o, la_dung: j === i })) }));
  };
  const addOption = () => setDraft((d) => (d.dapan.length >= MAX_DA ? d : { ...d, dapan: [...d.dapan, { ndda: '', la_dung: false }] }));
  const removeOption = (i) => {
    setDraftError('');
    setDraft((d) => {
      if (d.dapan.length <= MIN_DA) return d;
      const dapan = d.dapan.filter((_, j) => j !== i);
      if (!dapan.some((o) => o.la_dung)) dapan[0] = { ...dapan[0], la_dung: true };
      return { ...d, dapan };
    });
  };
  // Xáo thứ tự đáp án đã nhập (đáp án đúng đi theo nội dung)
  const shuffleOptions = () => setDraft((d) => {
    const filled = d.dapan.filter((o) => o.ndda.trim());
    const empty = d.dapan.filter((o) => !o.ndda.trim());
    return { ...d, dapan: [...shuffle(filled), ...empty] };
  });
  // Mẫu câu Đúng / Sai
  const useTrueFalse = () => {
    setDraftError('');
    setDraft((d) => ({ ...d, dapan: [{ ndda: 'Đúng', la_dung: true }, { ndda: 'Sai', la_dung: false }] }));
  };

  const isDuplicate = (text, ignoreKey = null) => {
    const t = norm(text);
    return customs.some((c) => c.key !== ignoreKey && norm(c.nd) === t)
      || [...selected.values()].some((x) => norm(x.nd) === t);
  };

  const addCustom = () => {
    const err = validateDraft(draft);
    if (err) return setDraftError(err);
    if (!editingKey && total >= MAX_CAU) return setDraftError(`Mỗi đề tối đa ${MAX_CAU} câu`);
    if (isDuplicate(draft.nd, editingKey)) return setDraftError('Câu hỏi này đã có trong đề');
    const item = {
      key: editingKey || newKey(),
      nd: draft.nd.trim(),
      do_kho: Number(draft.do_kho),
      giai_thich: draft.giai_thich.trim(),
      dapan: draft.dapan.filter((o) => o.ndda.trim()).map((o) => ({ ndda: o.ndda.trim(), la_dung: o.la_dung })),
    };
    if (editingKey) setCustoms((cur) => cur.map((c) => (c.key === editingKey ? item : c)));
    else setCustoms((cur) => [...cur, item]);
    flash(editingKey ? 'Đã lưu thay đổi' : 'Đã thêm câu hỏi vào đề');
    setDraft(emptyDraft(item.do_kho)); // giữ độ khó vừa chọn cho câu kế tiếp
    setEditingKey(null);
    setDraftError('');
    setError('');
  };

  const editCustom = (c) => {
    if (draftDirty && !window.confirm('Câu đang soạn dở sẽ bị thay thế. Tiếp tục?')) return;
    setDraft({ nd: c.nd, do_kho: c.do_kho, giai_thich: c.giai_thich, dapan: c.dapan.map((o) => ({ ...o })) });
    setEditingKey(c.key);
    setDraftError('');
    setTab('custom');
    if (step !== 2) goTo(2);
  };
  const cancelEdit = () => { setDraft(emptyDraft(draft.do_kho)); setEditingKey(null); setDraftError(''); };
  const removeCustom = (key) => {
    if (editingKey === key) cancelEdit();
    setCustoms((cur) => cur.filter((x) => x.key !== key));
  };
  const duplicateCustom = (c) => {
    if (total >= MAX_CAU) return setError(`Mỗi đề tối đa ${MAX_CAU} câu`);
    const copy = { ...c, key: newKey(), nd: `${c.nd} (bản sao)`.slice(0, MAX_LEN), dapan: c.dapan.map((o) => ({ ...o })) };
    setCustoms((cur) => {
      const i = cur.findIndex((x) => x.key === c.key);
      const n = [...cur];
      n.splice(i + 1, 0, copy);
      return n;
    });
    flash('Đã nhân đôi câu hỏi — nhớ sửa lại nội dung');
  };
  const clearCustoms = () => {
    if (!customs.length || !window.confirm(`Xoá toàn bộ ${customs.length} câu đã soạn?`)) return;
    setCustoms([]);
    cancelEdit();
  };

  /* ---- Nhập nhanh từ văn bản ---- */
  const parsed = useMemo(
    () => (tab === 'import' && importText.trim() ? parseQuestions(importText, { defaultDoKho: importLevel, maxLen: MAX_LEN, maxOpts: MAX_DA }) : []),
    [tab, importText, importLevel]
  );
  const parsedOk = parsed.filter((x) => x.ok);

  const loadFile = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    if (f.size > 300 * 1024) return flash('File quá lớn (tối đa 300KB)', 'warn');
    setImportText(await f.text());
  };

  const applyImport = () => {
    const room = MAX_CAU - total;
    if (room <= 0) return setError(`Mỗi đề tối đa ${MAX_CAU} câu`);
    const seen = new Set();
    const fresh = [];
    let dup = 0;
    for (const p of parsedOk) {
      const t = norm(p.nd);
      if (seen.has(t) || isDuplicate(p.nd)) { dup += 1; continue; }
      seen.add(t);
      fresh.push(p);
    }
    const take = fresh.slice(0, room);
    if (!take.length) return flash(dup ? 'Các câu này đã có trong đề' : 'Không có câu hợp lệ để thêm', 'warn');
    setCustoms((cur) => [...cur, ...take.map((p) => ({
      key: newKey(), nd: p.nd, do_kho: p.do_kho, giai_thich: p.giai_thich, dapan: p.dapan,
    }))]);
    setError('');
    const bad = parsed.length - parsedOk.length;
    const extra = [dup && `${dup} câu trùng bỏ qua`, fresh.length > room && 'một số câu vượt giới hạn 100 câu', bad && `${bad} câu lỗi chưa thêm`].filter(Boolean);
    flash(`Đã thêm ${take.length} câu${extra.length ? ` (${extra.join(', ')})` : ''}`, extra.length ? 'warn' : 'ok');
    if (!bad) setImportText('');
  };

  /* ---- Sắp xếp thứ tự câu trong đề (bước 3) ---- */
  const moveItem = (key, dir) => setOrder((cur) => {
    const i = cur.indexOf(key);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= cur.length) return cur;
    const n = [...cur];
    [n[i], n[j]] = [n[j], n[i]];
    return n;
  });
  const dropOn = (targetKey) => {
    if (!dragKey || dragKey === targetKey) return;
    setOrder((cur) => {
      const n = cur.filter((k) => k !== dragKey);
      n.splice(n.indexOf(targetKey), 0, dragKey);
      return n;
    });
  };
  const sortOrder = (mode) => {
    setUndoOrder(order);
    const info = new Map(items.map((it) => [it.key, it]));
    const level = (k) => Number(info.get(k)?.q.do_kho) || 0;
    const topic = (k) => (info.get(k)?.src === 'custom' ? '~' : info.get(k)?.q.ten_chuong || '~~');
    setOrder((cur) => {
      if (mode === 'shuffle') return shuffle(cur);
      if (mode === 'easy') return [...cur].sort((a, b) => level(a) - level(b));
      if (mode === 'hard') return [...cur].sort((a, b) => level(b) - level(a));
      if (mode === 'topic') return [...cur].sort((a, b) => topic(a).localeCompare(topic(b), 'vi'));
      return [...cur].sort((a, b) => (a.startsWith('b:') ? 0 : 1) - (b.startsWith('b:') ? 0 : 1)); // 'source'
    });
  };

  /* ---- Tạo đề ---- */
  const checks = [
    { ok: !!ten.trim() && !!monId, text: 'Đã đặt tên đề và chọn môn' },
    { ok: total > 0, text: 'Có ít nhất 1 câu hỏi' },
    { ok: !draftDirty, text: 'Không còn câu soạn dở' },
  ];
  const ready = checks.every((c) => c.ok);

  const submit = async () => {
    setError('');
    const err = validateStep(1) || validateStep(2);
    if (err) return setError(err);
    setSubmitting(true);
    try {
      const thuTu = items.length === total
        ? items.map((it) => (it.src === 'bank'
          ? { src: 'bank', id: it.q.id }
          : { src: 'custom', idx: customs.findIndex((c) => c.key === it.q.key) }))
        : undefined;
      await deOnTapService.create({
        ten_de: ten.trim(),
        mo_ta: moTa.trim(),
        mon_id: Number(monId),
        cauhoi_ids: [...selected.keys()],
        cau_hoi_moi: customs.map(({ nd, do_kho, giai_thich, dapan }) => ({ nd, do_kho, giai_thich, dapan })),
        thu_tu: thuTu,
      });
      submittedRef.current = true;
      try { localStorage.removeItem(draftKey); } catch { /* bỏ qua */ }
      navigate('/on-tap?tab=dethi');
    } catch (e) {
      setError(e.message);
      setSubmitting(false);
    }
  };

  // Ctrl/⌘ + Enter trong khung soạn = thêm câu
  const onDraftKey = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); addCustom(); }
  };

  const nameChips = monName === '—' ? [] : [`Ôn tập ${monName}`, `Ôn giữa kỳ ${monName}`, `Ôn cuối kỳ ${monName}`, `Luyện đề ${monName}`];
  const shownMon = monList.filter((m) => !monQ.trim() || m.tenmon.toLowerCase().includes(monQ.trim().toLowerCase()));
  const listShown = onlySelected ? [...selected.values()] : questions;

  /* ═════════════════════ GIAO DIỆN ═════════════════════ */
  return (
    <div className="space-y-5 pb-2" ref={topRef}>
      <Link to="/on-tap?tab=dethi" className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-indigo-600">
        <ArrowLeft className="w-4 h-4" /> Quay lại nội dung ôn tập
      </Link>

      {/* ── BANNER + CÁC BƯỚC ── */}
      <div className="hero-mesh relative overflow-hidden rounded-3xl text-white p-5 sm:p-7 shadow-xl shadow-indigo-500/25 space-y-6">
        <div className="pointer-events-none absolute -right-10 -top-12 w-56 h-56 rounded-full bg-white/10 blur-2xl" />

        <div className="relative flex flex-wrap items-center gap-x-5 gap-y-4">
          <div className="flex items-center gap-4 min-w-0 flex-1">
            <div className="w-12 h-12 rounded-2xl bg-white/15 ring-1 ring-white/30 flex items-center justify-center shrink-0 floaty">
              <FilePlus2 className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <h1 className="text-xl font-extrabold leading-tight tracking-tight">Tạo đề ôn tập</h1>
              <p className="text-xs text-white/70 mt-1.5 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 shrink-0" /> Đề bạn tạo chỉ hiển thị với tài khoản của bạn.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2.5 w-full sm:w-auto sm:min-w-[400px]">
            <HeroStat icon={BookOpen} label="Môn" value={monName} />
            <HeroStat icon={Layers} label="Số câu" value={`${total} / ${MAX_CAU}`} />
            <HeroStat icon={Clock} label="Ước tính" value={total ? fmtMinutes(minutes) : '—'} />
          </div>
        </div>

        <div className="relative">
          <Stepper steps={STEPS} step={step} maxStep={maxStep} onGo={goTo} />
        </div>
      </div>

      {/* ── BẢN NHÁP CHƯA HOÀN TẤT ── */}
      {pendingDraft && (
        <div className="slide-in flex flex-wrap items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5">
          <span className="w-9 h-9 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center shrink-0"><Save className="w-[18px] h-[18px]" /></span>
          <div className="min-w-0 flex-1 text-sm">
            <b className="text-amber-900">Bạn có một bản nháp chưa hoàn tất</b>
            <p className="text-xs text-amber-800/80 mt-0.5 truncate">
              “{pendingDraft.ten?.trim() || 'Chưa đặt tên'}” · {(pendingDraft.selected?.length || 0) + (pendingDraft.customs?.length || 0)} câu
              {pendingDraft.savedAt ? ` · lưu lúc ${hhmm(new Date(pendingDraft.savedAt))}` : ''}
            </p>
          </div>
          <button type="button" onClick={discardDraft} className="btn-secondary !py-2 !px-3.5 text-xs">Bỏ bản nháp</button>
          <button type="button" onClick={restoreDraft} className="btn-primary !py-2 !px-3.5 text-xs"><RotateCcw className="w-3.5 h-3.5" /> Khôi phục</button>
        </div>
      )}

      {/* ═════════ BƯỚC 1: THÔNG TIN ═════════ */}
      {step === 1 && (
        <div className="grid lg:grid-cols-[minmax(0,1fr)_300px] gap-5 items-start">
          <div className="space-y-5 min-w-0">
            <Panel icon={ClipboardList} title="Thông tin đề" sub="Đặt tên để dễ tìm lại sau này.">
              <div className="p-5 space-y-4">
                <label className="space-y-1.5 block">
                  <Label count={ten.length} max={200}>Tên đề *</Label>
                  <input className="input" maxLength={200} placeholder="VD: Ôn giữa kỳ Mạng máy tính"
                    value={ten} onChange={(e) => setTen(e.target.value)} />
                </label>
                {nameChips.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-slate-400 mr-1 inline-flex items-center gap-1"><Wand2 className="w-3.5 h-3.5" />Gợi ý:</span>
                    {nameChips.map((c) => (
                      <button key={c} type="button" onClick={() => setTen(c.slice(0, 200))}
                        className="px-3 py-1 rounded-full text-[0.8125rem] font-semibold border border-slate-200 bg-white text-slate-600 hover:border-indigo-300 hover:text-indigo-600 transition">
                        {c}
                      </button>
                    ))}
                  </div>
                )}
                <label className="space-y-1.5 block">
                  <Label hint="(không bắt buộc)" count={moTa.length} max={1000}>Mô tả</Label>
                  <textarea className="input min-h-[80px] resize-y" maxLength={1000} placeholder="Ghi chú ngắn về đề này"
                    value={moTa} onChange={(e) => setMoTa(e.target.value)} />
                </label>
              </div>
            </Panel>

            <Panel icon={BookOpen} title="Môn học" sub="Mỗi đề thuộc 1 môn. Đổi môn sẽ bỏ các câu đã có trong đề."
              right={monList.length > 0 && <span className="badge badge-slate">{monList.length} môn</span>}>
              <div className="p-5 space-y-3">
                {monList.length > 6 && (
                  <div className="relative">
                    <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input className="input !pl-10" placeholder="Tìm môn học..." value={monQ} onChange={(e) => setMonQ(e.target.value)} />
                  </div>
                )}
                {monList.length === 0 ? (
                  <div className="flex justify-center py-6 text-slate-400"><Loader2 className="w-5 h-5 animate-spin" /></div>
                ) : shownMon.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-400">Không có môn nào khớp “{monQ}”.</p>
                ) : (
                  <div className="grid sm:grid-cols-2 gap-3 max-h-[300px] overflow-y-auto pr-1">
                    {shownMon.map((m) => {
                      const on = String(m.id) === String(monId);
                      return (
                        <button key={m.id} type="button" onClick={() => changeMon(String(m.id))} aria-pressed={on}
                          className={`flex items-center gap-3 p-3.5 rounded-xl border-[1.5px] text-left transition ${
                            on ? 'border-indigo-500 bg-indigo-50 shadow-sm shadow-indigo-500/10' : 'border-slate-200 bg-white hover:border-indigo-300 hover:bg-slate-50'
                          }`}>
                          <span className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${on ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500'}`}>
                            <BookOpen className="w-4 h-4" />
                          </span>
                          <span className={`text-[0.9375rem] font-semibold flex-1 min-w-0 leading-snug ${on ? 'text-indigo-800' : 'text-slate-700'}`}>{m.tenmon}</span>
                          {on && <CheckCircle2 className="w-4 h-4 text-indigo-600 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </Panel>
          </div>

          {/* Giới thiệu chức năng */}
          <aside className="card p-5 space-y-4 lg:sticky lg:top-0">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
              <Sparkles className="w-4 h-4 text-indigo-600" /> Bạn có thể làm gì ở bước sau?
            </div>
            {[
              { icon: Database, tone: 'bg-indigo-50 text-indigo-600', t: 'Chọn từ ngân hàng', d: 'Lọc theo chủ đề, độ khó; bốc ngẫu nhiên theo số lượng hoặc theo độ khó.' },
              { icon: PenLine, tone: 'bg-purple-50 text-purple-600', t: 'Tự soạn câu hỏi', d: 'Có xem trước, xáo đáp án, mẫu Đúng/Sai.' },
              { icon: ClipboardPaste, tone: 'bg-emerald-50 text-emerald-600', t: 'Nhập nhanh', d: 'Dán cả loạt câu từ Word/Notes hoặc tải file .txt.' },
              { icon: ArrowUpDown, tone: 'bg-amber-50 text-amber-600', t: 'Sắp xếp thứ tự', d: 'Kéo thả, xáo trộn, xếp theo độ khó hoặc chủ đề.' },
              { icon: Save, tone: 'bg-slate-100 text-slate-600', t: 'Tự lưu nháp', d: 'Thoát giữa chừng vẫn khôi phục lại được.' },
            ].map(({ icon: Icon, tone, t, d }) => (
              <div key={t} className="flex gap-3">
                <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${tone}`}><Icon className="w-4 h-4" /></span>
                <div className="min-w-0">
                  <div className="text-[0.8125rem] font-bold leading-tight">{t}</div>
                  <p className="text-xs text-slate-500 mt-0.5 leading-snug">{d}</p>
                </div>
              </div>
            ))}
          </aside>
        </div>
      )}

      {/* ═════════ BƯỚC 2: CÂU HỎI ═════════ */}
      {step === 2 && (
        <div className="space-y-5">
          {/* Chọn nguồn câu hỏi */}
          <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3">
            {[
              { key: 'bank', label: 'Chọn từ ngân hàng', sub: 'Lọc và tích chọn câu có sẵn', icon: Database, count: selected.size, on: 'border-indigo-500 bg-indigo-50', iconOn: 'bg-indigo-600 text-white', countOn: 'bg-indigo-600 text-white' },
              { key: 'custom', label: 'Tự soạn câu hỏi', sub: 'Viết câu hỏi & đáp án riêng', icon: PenLine, count: customs.length, on: 'border-purple-500 bg-purple-50', iconOn: 'bg-purple-600 text-white', countOn: 'bg-purple-600 text-white' },
              { key: 'ai', label: 'Gemini RAG', sub: 'Sinh câu hỏi từ giáo trình đã tải lên', icon: Sparkles, count: null, on: 'border-indigo-500 bg-indigo-50', iconOn: 'bg-indigo-600 text-white', countOn: '' },
              { key: 'import', label: 'Nhập nhanh', sub: 'Dán nhiều câu từ văn bản', icon: ClipboardPaste, count: null, on: 'border-emerald-500 bg-emerald-50', iconOn: 'bg-emerald-600 text-white', countOn: '' },
            ].map(({ key, label, sub, icon: Icon, count, on: onCls, iconOn, countOn }) => {
              const on = tab === key;
              return (
                <button key={key} type="button" onClick={() => setTab(key)} aria-pressed={on}
                  className={`flex items-center gap-3.5 p-4 rounded-2xl border-[1.5px] text-left transition ${
                    on ? `${onCls} shadow-sm` : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}>
                  <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${on ? iconOn : 'bg-slate-100 text-slate-500'}`}>
                    <Icon className="w-5 h-5" />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-bold leading-tight">{label}</span>
                    <span className="block text-[0.8125rem] text-slate-500 mt-0.5">{sub}</span>
                  </span>
                  {count !== null && (
                    <span className={`min-w-[28px] h-7 px-2 rounded-full text-xs font-bold tabular-nums flex items-center justify-center ${
                      on ? countOn : 'bg-slate-100 text-slate-600'
                    }`}>{count}</span>
                  )}
                </button>
              );
            })}
          </div>

          {tab === 'ai' && (
            <div className="card p-5 space-y-4">
              <div className="flex items-center gap-2 text-sm font-bold text-indigo-700"><Sparkles className="w-5 h-5" /> Tạo câu hỏi bằng Gemini File Search</div>
              <p className="text-xs text-slate-600">Gemini tìm kiến thức trong tài liệu giảng viên đã lập chỉ mục của môn đang chọn. Câu tạo ra được đưa vào nhóm câu tự soạn để bạn kiểm tra và chỉnh sửa trước khi tạo đề.</p>
              <div className="grid sm:grid-cols-3 gap-3">
                <label className="grid gap-1 text-xs font-semibold text-slate-600 sm:col-span-1">Nguồn tài liệu
                  <select value={aiDocumentId} onChange={(e) => setAiDocumentId(e.target.value)} className="border border-slate-200 rounded-lg p-2.5 w-full bg-white">
                    {!aiDocuments.length && <option value="">Chưa có tài liệu</option>}
                    {aiDocuments.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}
                  </select>
                </label>
                <label className="grid gap-1 text-xs font-semibold text-slate-600">Số câu
                  <input type="number" value={aiCount} min={1} max={20} onChange={(e) => setAiCount(Math.min(20, Math.max(1, Number(e.target.value) || 1)))} className="border border-slate-200 rounded-lg p-2.5 w-full" />
                </label>
                <label className="grid gap-1 text-xs font-semibold text-slate-600">Độ khó
                  <select value={aiDifficulty} onChange={(e) => setAiDifficulty(Number(e.target.value))} className="border border-slate-200 rounded-lg p-2.5 w-full bg-white">
                    <option value={1}>Dễ</option><option value={2}>Trung bình</option><option value={3}>Khó</option>
                  </select>
                </label>
              </div>
              <button type="button" onClick={generateWithGemini} disabled={!aiDocumentId || aiGenerating || total >= MAX_CAU}
                className="btn-primary !px-5 !py-2.5 text-xs disabled:opacity-50 flex items-center gap-2">
                {aiGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
                {aiGenerating ? 'Gemini đang truy xuất và tạo câu hỏi...' : 'Tạo câu hỏi từ tài liệu'}
              </button>
              {!aiDocuments.length && <p className="text-xs text-amber-700">Hãy nhờ giảng viên tải lên / lập chỉ mục tài liệu ở mục Quản lý tài liệu. Tài liệu cũ dùng Qdrant cần lập chỉ mục lại bằng Gemini.</p>}
              <p className="text-xs text-slate-500">Câu AI có thể sai; hãy xem lại từng đáp án tại thẻ “Tự soạn câu hỏi” trước khi lưu đề.</p>
            </div>
          )}

          {/* ── Ngân hàng câu hỏi ── */}
          {tab === 'bank' && (
            <div className="grid lg:grid-cols-[270px_minmax(0,1fr)] gap-5 items-start">
              {/* Bộ lọc */}
              <aside className="card p-4 space-y-5 lg:sticky lg:top-0">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
                  <ListFilter className="w-4 h-4 text-indigo-600" /> Bộ lọc
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input className="input !pl-10" placeholder="Tìm câu hỏi..." value={q} onChange={(e) => setQ(e.target.value)} />
                </div>

                <div className="space-y-2">
                  <div className="text-[0.75rem] font-extrabold uppercase tracking-wider text-slate-400">Độ khó</div>
                  <div className="flex flex-wrap gap-1.5">
                    {[['', 'Tất cả'], ...Object.entries(DO_KHO).map(([k, v]) => [k, v.label])].map(([k, label]) => (
                      <button key={k} type="button" onClick={() => setDoKho(k)}
                        className={`px-3 py-1.5 rounded-full text-[0.8125rem] font-semibold border transition ${
                          doKho === k ? 'bg-indigo-600 border-indigo-600 text-white' : 'bg-white border-slate-200 text-slate-600 hover:border-indigo-300'
                        }`}>{label}</button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-[0.75rem] font-extrabold uppercase tracking-wider text-slate-400">Chủ đề</div>
                  <div className="space-y-1 max-h-[200px] overflow-y-auto pr-1">
                    {[{ id: '', ten_chuong: 'Tất cả chủ đề' }, ...chuongList].map((c) => {
                      const on = String(c.id) === String(chuongId);
                      return (
                        <button key={c.id || 'all'} type="button" onClick={() => setChuongId(c.id === '' ? '' : String(c.id))}
                          className={`w-full text-left px-3 py-2 rounded-lg text-xs transition ${
                            on ? 'bg-indigo-50 text-indigo-700 font-bold' : 'text-slate-600 hover:bg-slate-50'
                          }`}>{c.ten_chuong}</button>
                      );
                    })}
                  </div>
                </div>

                {/* Chọn ngẫu nhiên */}
                <div className="pt-4 border-t border-slate-100 space-y-3">
                  <div className="text-[0.75rem] font-extrabold uppercase tracking-wider text-slate-400">Chọn ngẫu nhiên</div>
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100">
                    {[['n', 'Theo số lượng'], ['level', 'Theo độ khó']].map(([k, label]) => (
                      <button key={k} type="button" onClick={() => setRandMode(k)}
                        className={`py-1.5 rounded-lg text-xs font-semibold transition ${
                          randMode === k ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                        }`}>{label}</button>
                    ))}
                  </div>

                  {randMode === 'n' ? (
                    <div className="flex items-center gap-2">
                      <input type="number" min={1} max={MAX_CAU} className="input !w-20 !py-2 text-center" aria-label="Số câu cần chọn"
                        value={randomN} onChange={(e) => setRandomN(e.target.value)} />
                      <span className="text-xs text-slate-500">câu (có {questions.length})</span>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {Object.entries(DO_KHO).map(([k, v]) => (
                        <div key={k} className="flex items-center gap-2">
                          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${LEVEL_BAR[k]}`} />
                          <span className="text-xs font-semibold text-slate-700 flex-1">{v.label}
                            <span className="font-normal text-slate-400"> · có {levelCount[k]}</span>
                          </span>
                          <input type="number" min={0} max={MAX_CAU} className="input !w-16 !py-1.5 text-center" aria-label={`Số câu ${v.label}`}
                            value={randLevels[k]} onChange={(e) => setRandLevels((cur) => ({ ...cur, [k]: e.target.value }))} />
                        </div>
                      ))}
                    </div>
                  )}

                  <label className="flex items-start gap-2 text-xs text-slate-600 cursor-pointer select-none">
                    <input type="checkbox" className="mt-0.5 accent-indigo-600" checked={randKeep} onChange={(e) => setRandKeep(e.target.checked)} />
                    <span>Giữ các câu đã chọn, chỉ bổ sung thêm</span>
                  </label>
                  <button type="button" onClick={pickRandom} disabled={!questions.length}
                    className="btn-secondary w-full !py-2 text-xs disabled:opacity-40">
                    <Shuffle className="w-3.5 h-3.5" /> Chọn ngẫu nhiên
                  </button>
                  <p className="text-[0.8125rem] text-slate-400 leading-snug">Lấy từ danh sách đang lọc{randKeep ? '.' : ', thay thế lựa chọn hiện tại.'}</p>
                </div>
              </aside>

              {/* Danh sách câu hỏi */}
              <div className="card overflow-hidden min-w-0">
                <div className="flex flex-wrap items-center gap-3 px-4 py-3 bg-slate-50/70 border-b border-slate-100">
                  <div className="inline-flex p-1 rounded-xl bg-slate-100 text-xs font-semibold">
                    <button type="button" onClick={() => setOnlySelected(false)}
                      className={`px-3 py-1.5 rounded-lg transition ${!onlySelected ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500'}`}>
                      {loadingQ ? 'Đang tải…' : `Tất cả (${questions.length})`}
                    </button>
                    <button type="button" onClick={() => setOnlySelected(true)}
                      className={`px-3 py-1.5 rounded-lg transition ${onlySelected ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500'}`}>
                      Đã chọn ({selected.size})
                    </button>
                  </div>
                  <div className="ml-auto flex items-center gap-2">
                    {selected.size > 0 && (
                      <button type="button" onClick={() => setSelected(new Map())} className="text-xs font-bold text-slate-400 hover:text-rose-600">Bỏ chọn hết</button>
                    )}
                    {!onlySelected && (
                      <button type="button" onClick={toggleAllShown} disabled={!questions.length}
                        className="btn-secondary !py-1.5 !px-3 text-xs disabled:opacity-40">
                        {allShownSelected ? 'Bỏ chọn danh sách này' : 'Chọn cả danh sách này'}
                      </button>
                    )}
                  </div>
                </div>

                <div className="max-h-[560px] overflow-y-auto divide-y divide-slate-100">
                  {loadingQ && !onlySelected ? (
                    <div className="flex justify-center py-14 text-slate-400"><Loader2 className="w-5 h-5 animate-spin" /></div>
                  ) : listShown.length === 0 ? (
                    <div className="p-10 text-center text-xs text-slate-400">
                      {onlySelected ? 'Bạn chưa chọn câu nào từ ngân hàng.' : 'Không có câu hỏi nào khớp bộ lọc.'}
                    </div>
                  ) : (
                    listShown.map((x, i) => {
                      const on = selected.has(x.id);
                      const open = expanded.has(`b:${x.id}`);
                      return (
                        <div key={x.id} className={`border-l-4 transition ${on ? 'bg-indigo-50/60 border-l-indigo-500' : 'border-l-transparent hover:bg-slate-50'}`}>
                          <div className="flex items-start gap-1 pr-3">
                            <button type="button" onClick={() => toggle(x)} aria-pressed={on}
                              className="flex-1 min-w-0 text-left flex items-start gap-3 pl-4 pr-2 py-3.5">
                              <Tick on={on} />
                              <span className="min-w-0 flex-1 space-y-1.5">
                                <span className="block text-[0.9375rem] font-medium leading-relaxed">
                                  <span className="text-slate-400 mr-1.5 tabular-nums">{i + 1}.</span>{x.nd}
                                </span>
                                <span className="flex flex-wrap items-center gap-1.5 text-[0.8125rem] text-slate-400">
                                  {x.tu_soan && <span className="badge badge-purple">Tự soạn</span>}
                                  <span>{x.ten_chuong || (x.tu_soan ? 'Câu bạn đã soạn' : 'Chưa phân chủ đề')}</span>
                                </span>
                              </span>
                              <span className={`badge shrink-0 ${DO_KHO[x.do_kho]?.cls || 'badge-slate'}`}>{DO_KHO[x.do_kho]?.label || '—'}</span>
                            </button>
                            <button type="button" onClick={() => toggleExpand(`b:${x.id}`)} aria-expanded={open}
                              title={open ? 'Ẩn đáp án' : 'Xem các đáp án'}
                              className="mt-3 w-8 h-8 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-white flex items-center justify-center shrink-0">
                              <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />
                            </button>
                          </div>
                          {open && (
                            <div className="pl-[3.25rem] pr-4 pb-3.5 slide-in">
                              <OptionList dapan={x.dapan} compact />
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
                {questions.length >= 300 && !onlySelected && (
                  <p className="px-4 py-2.5 text-[0.8125rem] text-slate-400 border-t border-slate-100">Chỉ hiển thị 300 câu đầu — hãy dùng bộ lọc để thu hẹp.</p>
                )}
              </div>
            </div>
          )}

          {/* ── Tự soạn câu hỏi ── */}
          {tab === 'custom' && (
            <div className="grid lg:grid-cols-2 gap-5 items-start">
              {/* Form soạn */}
              <Panel icon={PenLine} tone="purple" title={editingKey ? 'Sửa câu hỏi' : 'Soạn câu mới'}
                sub={editingKey ? 'Sửa xong bấm “Lưu thay đổi” — câu giữ nguyên vị trí trong đề.' : 'Điền xong bấm “Thêm câu hỏi vào đề” (hoặc Ctrl + Enter).'}>
                <div className="p-5 space-y-5" onKeyDown={onDraftKey}>
                  {editingKey && (
                    <div className="flex items-center gap-2 rounded-xl bg-indigo-50 border border-indigo-100 px-3 py-2 text-xs text-indigo-800">
                      <Pencil className="w-3.5 h-3.5 shrink-0" /> Đang sửa một câu đã soạn.
                      <button type="button" onClick={cancelEdit} className="ml-auto font-bold hover:underline">Huỷ sửa</button>
                    </div>
                  )}

                  <label className="space-y-1.5 block">
                    <Label count={draft.nd.length} max={MAX_LEN}>Nội dung câu hỏi *</Label>
                    <textarea className="input min-h-[84px] resize-y" maxLength={MAX_LEN}
                      placeholder="VD: Giao thức nào hoạt động ở tầng vận chuyển?"
                      value={draft.nd} onChange={(e) => setDraftField('nd', e.target.value)} />
                  </label>

                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Label hint="— bấm chữ cái để đánh dấu đáp án đúng">Các đáp án *</Label>
                      <div className="flex items-center gap-1.5">
                        <button type="button" onClick={useTrueFalse}
                          className="px-2.5 py-1 rounded-lg text-xs font-semibold border border-slate-200 text-slate-600 hover:border-purple-300 hover:text-purple-700 transition">
                          Mẫu Đúng/Sai
                        </button>
                        <button type="button" onClick={shuffleOptions} disabled={draft.dapan.filter((o) => o.ndda.trim()).length < 2}
                          className="px-2.5 py-1 rounded-lg text-xs font-semibold border border-slate-200 text-slate-600 hover:border-purple-300 hover:text-purple-700 transition disabled:opacity-40">
                          <Shuffle className="w-3 h-3 inline -mt-0.5 mr-1" />Xáo đáp án
                        </button>
                      </div>
                    </div>
                    {draft.dapan.map((o, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <button type="button" onClick={() => setCorrect(i)} aria-pressed={o.la_dung}
                          title={o.la_dung ? 'Đáp án đúng' : 'Đặt làm đáp án đúng'}
                          className={`w-8 h-8 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 transition ${
                            o.la_dung ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                          }`}>
                          {o.la_dung ? <Check className="w-4 h-4" strokeWidth={3} /> : LETTERS[i]}
                        </button>
                        <input className={`input !py-2 ${o.la_dung ? '!border-emerald-300 !bg-emerald-50/40' : ''}`}
                          maxLength={MAX_LEN} placeholder={`Đáp án ${LETTERS[i]}`}
                          value={o.ndda} onChange={(e) => setOption(i, e.target.value)} />
                        <button type="button" onClick={() => removeOption(i)} disabled={draft.dapan.length <= MIN_DA}
                          title="Bỏ đáp án này"
                          className="text-slate-400 hover:text-rose-600 disabled:opacity-30 disabled:hover:text-slate-400">
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                    {draft.dapan.length < MAX_DA && (
                      <button type="button" onClick={addOption}
                        className="text-xs font-bold text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1">
                        <Plus className="w-3.5 h-3.5" /> Thêm đáp án
                      </button>
                    )}
                  </div>

                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <Label>Độ khó</Label>
                      <div className="flex gap-1.5">
                        {Object.entries(DO_KHO).map(([k, v]) => {
                          const on = Number(draft.do_kho) === Number(k);
                          return (
                            <button key={k} type="button" onClick={() => setDraftField('do_kho', Number(k))}
                              className={`flex-1 py-2 rounded-lg text-xs font-semibold border transition ${
                                on ? 'bg-indigo-600 border-indigo-600 text-white' : 'bg-white border-slate-200 text-slate-600 hover:border-indigo-300'
                              }`}>{v.label}</button>
                          );
                        })}
                      </div>
                    </div>
                    <label className="space-y-1.5 block">
                      <Label hint="(không bắt buộc)" count={draft.giai_thich.length} max={1000}>Giải thích đáp án</Label>
                      <input className="input" maxLength={1000} placeholder="Hiện ra khi xem lại bài làm"
                        value={draft.giai_thich} onChange={(e) => setDraftField('giai_thich', e.target.value)} />
                    </label>
                  </div>

                  {draftDirty && (
                    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
                      <div className="text-[0.75rem] font-extrabold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                        <Eye className="w-3.5 h-3.5" /> Xem trước
                      </div>
                      <p className="text-[0.9375rem] font-medium leading-relaxed">{draft.nd.trim() || <span className="text-slate-300">Nội dung câu hỏi…</span>}</p>
                      <OptionList dapan={draft.dapan.filter((o) => o.ndda.trim())} compact />
                    </div>
                  )}

                  {draftError && (
                    <p className="text-xs text-rose-600 bg-rose-50 border border-rose-100 rounded-lg px-3 py-2">{draftError}</p>
                  )}

                  <div className="flex justify-end gap-2 pt-1">
                    {draftDirty && !editingKey && (
                      <button type="button" onClick={() => { setDraft(emptyDraft(draft.do_kho)); setDraftError(''); }} className="btn-secondary !py-2 !px-3.5 text-xs">
                        Xoá nội dung
                      </button>
                    )}
                    <button type="button" onClick={addCustom} className="btn-primary !py-2 !px-4 text-xs">
                      {editingKey ? <Save className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                      {editingKey ? 'Lưu thay đổi' : 'Thêm câu hỏi vào đề'}
                    </button>
                  </div>
                </div>
              </Panel>

              {/* Câu đã soạn */}
              <Panel icon={ListChecks} tone="purple" title="Câu đã soạn"
                right={(
                  <div className="flex items-center gap-2">
                    {customs.length > 0 && (
                      <button type="button" onClick={clearCustoms} className="text-xs font-bold text-slate-400 hover:text-rose-600">Xoá hết</button>
                    )}
                    <span className="badge badge-purple">{customs.length} câu</span>
                  </div>
                )}>
                {customs.length === 0 ? (
                  <div className="p-10 text-center text-xs text-slate-400 leading-relaxed">
                    Chưa có câu nào.<br />Soạn câu ở khung bên cạnh rồi bấm “Thêm câu hỏi vào đề”.
                  </div>
                ) : (
                  <div className="max-h-[640px] overflow-y-auto divide-y divide-slate-100">
                    {customs.map((c, idx) => (
                      <div key={c.key} className={`px-4 py-3.5 space-y-2 ${editingKey === c.key ? 'bg-indigo-50/60' : ''}`}>
                        <div className="flex items-start gap-2.5">
                          <p className="text-[0.9375rem] font-medium leading-relaxed flex-1 min-w-0">
                            <span className="text-slate-400 mr-1.5">Câu {idx + 1}.</span>{c.nd}
                          </p>
                          <button type="button" onClick={() => duplicateCustom(c)} title="Nhân đôi" className="text-slate-400 hover:text-indigo-600"><Copy className="w-4 h-4" /></button>
                          <button type="button" onClick={() => editCustom(c)} title="Sửa" className="text-slate-400 hover:text-indigo-600"><Pencil className="w-4 h-4" /></button>
                          <button type="button" onClick={() => removeCustom(c.key)} title="Xoá" className="text-slate-400 hover:text-rose-600"><Trash2 className="w-4 h-4" /></button>
                        </div>
                        <OptionList dapan={c.dapan} compact />
                        <div className="flex items-center gap-2">
                          <span className={`badge ${DO_KHO[c.do_kho]?.cls || 'badge-slate'}`}>{DO_KHO[c.do_kho]?.label}</span>
                          {c.giai_thich && <span className="text-[0.8125rem] text-slate-400 truncate">Giải thích: {c.giai_thich}</span>}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Panel>
            </div>
          )}

          {/* ── Nhập nhanh ── */}
          {tab === 'import' && (
            <div className="grid lg:grid-cols-2 gap-5 items-start">
              <Panel icon={ClipboardPaste} tone="emerald" title="Dán văn bản câu hỏi"
                sub="Mỗi câu: nội dung, các đáp án A. B. C. …, đánh dấu đáp án đúng bằng * hoặc dòng “Đáp án: B”.">
                <div className="p-5 space-y-4">
                  <textarea className="input min-h-[300px] resize-y font-mono !text-[0.8125rem] leading-relaxed"
                    placeholder={'Câu 1: Nội dung câu hỏi?\nA. Đáp án sai\n*B. Đáp án đúng\nC. Đáp án sai\nGiải thích: (không bắt buộc)'}
                    value={importText} onChange={(e) => setImportText(e.target.value)} spellCheck={false} />
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" onClick={() => setImportText(SAMPLE_TEXT)} className="btn-secondary !py-2 !px-3 text-xs">
                      <Wand2 className="w-3.5 h-3.5" /> Chèn mẫu
                    </button>
                    <label className="btn-secondary !py-2 !px-3 text-xs cursor-pointer">
                      <Upload className="w-3.5 h-3.5" /> Tải file .txt
                      <input type="file" accept=".txt,text/plain" className="hidden" onChange={loadFile} />
                    </label>
                    {importText && (
                      <button type="button" onClick={() => setImportText('')} className="text-xs font-bold text-slate-400 hover:text-rose-600 ml-auto">Xoá nội dung</button>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <Label hint="— dùng cho câu không ghi “Độ khó:”">Độ khó mặc định</Label>
                    <div className="flex gap-1.5">
                      {Object.entries(DO_KHO).map(([k, v]) => (
                        <button key={k} type="button" onClick={() => setImportLevel(Number(k))}
                          className={`flex-1 py-2 rounded-lg text-xs font-semibold border transition ${
                            importLevel === Number(k) ? 'bg-emerald-600 border-emerald-600 text-white' : 'bg-white border-slate-200 text-slate-600 hover:border-emerald-300'
                          }`}>{v.label}</button>
                      ))}
                    </div>
                  </div>
                </div>
              </Panel>

              <Panel icon={Eye} tone="emerald" title="Kết quả phân tích"
                right={parsed.length > 0 && (
                  <span className="flex items-center gap-1.5">
                    <span className="badge badge-emerald">{parsedOk.length} hợp lệ</span>
                    {parsed.length - parsedOk.length > 0 && <span className="badge badge-rose">{parsed.length - parsedOk.length} lỗi</span>}
                  </span>
                )}>
                {parsed.length === 0 ? (
                  <div className="p-10 text-center text-xs text-slate-400 leading-relaxed">
                    <Info className="w-5 h-5 mx-auto mb-2 text-slate-300" />
                    Dán văn bản ở khung bên cạnh, các câu sẽ được nhận dạng ngay tại đây.
                  </div>
                ) : (
                  <>
                    <div className="max-h-[420px] overflow-y-auto divide-y divide-slate-100">
                      {parsed.map((p, i) => (
                        <div key={i} className={`px-4 py-3.5 space-y-2 ${p.ok ? '' : 'bg-rose-50/40'}`}>
                          <div className="flex items-start gap-2.5">
                            {p.ok
                              ? <CheckCircle2 className="w-4 h-4 mt-0.5 text-emerald-600 shrink-0" />
                              : <AlertTriangle className="w-4 h-4 mt-0.5 text-rose-500 shrink-0" />}
                            <p className="text-[0.9375rem] font-medium leading-relaxed flex-1 min-w-0">
                              <span className="text-slate-400 mr-1.5">Câu {i + 1}.</span>{p.nd || <span className="text-slate-300">(trống)</span>}
                            </p>
                            <span className={`badge shrink-0 ${DO_KHO[p.do_kho]?.cls || 'badge-slate'}`}>{DO_KHO[p.do_kho]?.label}</span>
                          </div>
                          {p.ok
                            ? <OptionList dapan={p.dapan} compact />
                            : (
                              <ul className="text-xs text-rose-700 space-y-0.5 pl-6 list-disc">
                                {p.errors.map((e) => <li key={e}>{e}</li>)}
                                <li className="text-slate-400 list-none -ml-0.5">Bắt đầu từ dòng {p.line}</li>
                              </ul>
                            )}
                        </div>
                      ))}
                    </div>
                    <div className="flex items-center justify-between gap-3 px-4 py-3 border-t border-slate-100 bg-slate-50/70">
                      <span className="text-xs text-slate-500">Câu lỗi sẽ không được thêm.</span>
                      <button type="button" onClick={applyImport} disabled={!parsedOk.length} className="btn-success !py-2 !px-4 text-xs">
                        <Plus className="w-3.5 h-3.5" /> Thêm {parsedOk.length} câu vào đề
                      </button>
                    </div>
                  </>
                )}
              </Panel>
            </div>
          )}
        </div>
      )}

      {/* ═════════ BƯỚC 3: XEM LẠI ═════════ */}
      {step === 3 && (
        <div className="grid lg:grid-cols-[330px_minmax(0,1fr)] gap-5 items-start">
          {/* Tóm tắt */}
          <div className="space-y-5 lg:sticky lg:top-0">
            <section className="card p-5 space-y-4">
              <div>
                <div className="flex items-center justify-between">
                  <div className="text-[0.75rem] font-extrabold uppercase tracking-wider text-slate-400">Tên đề</div>
                  <button type="button" onClick={() => goTo(1)} className="text-xs font-bold text-indigo-600 hover:underline inline-flex items-center gap-1"><Pencil className="w-3 h-3" />Sửa</button>
                </div>
                <div className="text-sm font-bold mt-1 leading-snug break-words">{ten.trim() || '—'}</div>
                {moTa.trim() && <p className="text-xs text-slate-500 mt-1 break-words">{moTa.trim()}</p>}
              </div>
              <div className="pt-4 border-t border-slate-100 grid grid-cols-2 gap-3">
                <div className="min-w-0">
                  <div className="text-[0.75rem] font-extrabold uppercase tracking-wider text-slate-400">Môn học</div>
                  <div className="text-sm font-semibold mt-1 leading-snug">{monName}</div>
                </div>
                <div>
                  <div className="text-[0.75rem] font-extrabold uppercase tracking-wider text-slate-400">Thời gian ước tính</div>
                  <div className="text-sm font-semibold mt-1">{total ? fmtMinutes(minutes) : '—'}</div>
                </div>
              </div>
              <div className="pt-4 border-t border-slate-100 space-y-3">
                <div className="flex items-end justify-between">
                  <span className="text-xs font-semibold text-slate-600">Tổng số câu</span>
                  <span className="text-xs tabular-nums text-slate-400"><b className="text-2xl font-extrabold text-slate-800">{total}</b> / {MAX_CAU}</span>
                </div>
                <StackBar parts={[
                  { label: 'Từ ngân hàng', value: selected.size, cls: 'bg-indigo-500' },
                  { label: 'Tự soạn', value: customs.length, cls: 'bg-purple-400' },
                  { label: 'Còn trống', value: Math.max(0, MAX_CAU - total), cls: 'bg-slate-100' },
                ]} />
                <div className="space-y-1 text-[0.8125rem] text-slate-500">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-indigo-500" />Từ ngân hàng</span>
                    <b className="text-slate-700 tabular-nums">{selected.size}</b>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-purple-400" />Tự soạn / nhập nhanh</span>
                    <b className="text-slate-700 tabular-nums">{customs.length}</b>
                  </div>
                </div>
              </div>
            </section>

            <section className="card p-5 space-y-3">
              <div className="text-xs font-bold text-slate-700">Phân bố độ khó</div>
              <StackBar parts={Object.entries(DO_KHO).map(([k, v]) => ({ label: v.label, value: dist[k], cls: LEVEL_BAR[k] }))} />
              <div className="grid grid-cols-3 gap-2">
                {Object.entries(DO_KHO).map(([k, v]) => (
                  <div key={k} className="rounded-xl border border-slate-200 py-2.5 text-center">
                    <div className="text-lg font-extrabold tabular-nums leading-none">{dist[k]}</div>
                    <span className={`badge mt-2 ${v.cls}`}>{v.label}</span>
                  </div>
                ))}
              </div>
            </section>

            {topics.length > 0 && (
              <section className="card p-5 space-y-3">
                <div className="text-xs font-bold text-slate-700">Phân bố theo chủ đề</div>
                <ul className="space-y-2.5 max-h-[220px] overflow-y-auto pr-1">
                  {topics.map(([name, n]) => (
                    <li key={name} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate text-slate-600">{name}</span>
                        <b className="tabular-nums text-slate-700 shrink-0">{n}</b>
                      </div>
                      <div className="progress-track"><div className="progress-fill" style={{ width: `${(n / total) * 100}%` }} /></div>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section className="card p-5">
              <ul className="space-y-2">
                {checks.map((c) => (
                  <li key={c.text} className={`flex items-center gap-2 text-xs ${c.ok ? 'text-emerald-700 font-medium' : 'text-slate-400'}`}>
                    {c.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <Circle className="w-4 h-4 shrink-0" />}
                    {c.text}
                  </li>
                ))}
              </ul>
              {draftDirty && (
                <p className="mt-3 text-[0.8125rem] text-amber-700 bg-amber-50 border border-amber-100 rounded-lg p-2.5 flex gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
                  Bạn còn câu đang soạn chưa thêm vào đề. Quay lại bước 2 để thêm hoặc xoá.
                </p>
              )}
            </section>
          </div>

          {/* Toàn bộ câu hỏi trong đề (kéo thả để đổi thứ tự) */}
          <Panel icon={Eye} title="Các câu hỏi trong đề" sub="Kéo thả (hoặc dùng mũi tên) để đổi thứ tự, bỏ bớt câu không cần."
            right={<span className="badge badge-indigo">{total} câu</span>}>
            {total > 1 && (
              <div className="flex flex-wrap items-center gap-1.5 px-4 py-3 border-b border-slate-100 bg-slate-50/60">
                <span className="text-xs font-semibold text-slate-500 mr-1 inline-flex items-center gap-1"><ArrowUpDown className="w-3.5 h-3.5" />Sắp xếp:</span>
                {[
                  ['shuffle', 'Xáo trộn', Shuffle],
                  ['easy', 'Dễ → Khó', null],
                  ['hard', 'Khó → Dễ', null],
                  ['topic', 'Theo chủ đề', null],
                  ['source', 'Ngân hàng trước', null],
                ].map(([k, label, Icon]) => (
                  <button key={k} type="button" onClick={() => sortOrder(k)}
                    className="px-2.5 py-1 rounded-lg text-xs font-semibold border border-slate-200 bg-white text-slate-600 hover:border-indigo-300 hover:text-indigo-600 transition">
                    {Icon && <Icon className="w-3 h-3 inline -mt-0.5 mr-1" />}{label}
                  </button>
                ))}
                {undoOrder && (
                  <button type="button" onClick={() => { setOrder(undoOrder); setUndoOrder(null); }}
                    className="ml-auto text-xs font-bold text-indigo-600 hover:underline inline-flex items-center gap-1">
                    <Undo2 className="w-3.5 h-3.5" /> Hoàn tác
                  </button>
                )}
              </div>
            )}
            {total === 0 ? (
              <div className="p-10 text-center text-xs text-slate-400">Đề chưa có câu hỏi nào. Quay lại bước 2 để thêm.</div>
            ) : (
              <ol className="max-h-[680px] overflow-y-auto divide-y divide-slate-100">
                {items.map((it, i) => {
                  const open = expanded.has(it.key);
                  const isBank = it.src === 'bank';
                  return (
                    <li key={it.key}
                      draggable
                      onDragStart={(e) => { setDragKey(it.key); e.dataTransfer.effectAllowed = 'move'; }}
                      onDragOver={(e) => { e.preventDefault(); if (overKey !== it.key) setOverKey(it.key); }}
                      onDrop={(e) => { e.preventDefault(); dropOn(it.key); setDragKey(null); setOverKey(null); }}
                      onDragEnd={() => { setDragKey(null); setOverKey(null); }}
                      className={`px-3 py-3.5 transition ${dragKey === it.key ? 'opacity-40' : ''} ${
                        overKey === it.key && dragKey && dragKey !== it.key ? 'bg-indigo-50 shadow-[inset_0_2px_0_0_#6366f1]' : ''
                      }`}>
                      <div className="flex items-start gap-2">
                        <span className="mt-1 text-slate-300 hover:text-slate-500 cursor-grab active:cursor-grabbing shrink-0 hidden sm:block" title="Kéo để đổi thứ tự">
                          <GripVertical className="w-4 h-4" />
                        </span>
                        <span className="w-7 h-7 rounded-lg bg-slate-100 text-slate-500 text-[0.8125rem] font-bold flex items-center justify-center shrink-0 tabular-nums">{i + 1}</span>
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <p className="text-[0.9375rem] font-medium leading-relaxed">{it.q.nd}</p>
                          <div className="flex flex-wrap items-center gap-1.5 text-[0.8125rem] text-slate-400">
                            <span className={`badge ${isBank ? 'badge-indigo' : 'badge-purple'}`}>{isBank ? 'Ngân hàng' : 'Tự soạn'}</span>
                            <span className={`badge ${DO_KHO[it.q.do_kho]?.cls || 'badge-slate'}`}>{DO_KHO[it.q.do_kho]?.label || '—'}</span>
                            {isBank && it.q.ten_chuong && <span className="truncate">{it.q.ten_chuong}</span>}
                            {!isBank && it.q.giai_thich && <span className="truncate">Giải thích: {it.q.giai_thich}</span>}
                          </div>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button type="button" onClick={() => moveItem(it.key, -1)} disabled={i === 0} title="Lên"
                            className="w-7 h-7 rounded-md text-slate-400 hover:text-indigo-600 hover:bg-slate-100 disabled:opacity-25 disabled:hover:bg-transparent flex items-center justify-center"><ArrowUp className="w-4 h-4" /></button>
                          <button type="button" onClick={() => moveItem(it.key, 1)} disabled={i === items.length - 1} title="Xuống"
                            className="w-7 h-7 rounded-md text-slate-400 hover:text-indigo-600 hover:bg-slate-100 disabled:opacity-25 disabled:hover:bg-transparent flex items-center justify-center"><ArrowDown className="w-4 h-4" /></button>
                          <button type="button" onClick={() => toggleExpand(it.key)} title={open ? 'Ẩn đáp án' : 'Xem đáp án'} aria-expanded={open}
                            className="w-7 h-7 rounded-md text-slate-400 hover:text-indigo-600 hover:bg-slate-100 flex items-center justify-center"><ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} /></button>
                          {!isBank && (
                            <button type="button" onClick={() => editCustom(it.q)} title="Sửa"
                              className="w-7 h-7 rounded-md text-slate-400 hover:text-indigo-600 hover:bg-slate-100 flex items-center justify-center"><Pencil className="w-4 h-4" /></button>
                          )}
                          <button type="button" onClick={() => (isBank ? toggle(it.q) : removeCustom(it.q.key))} title="Bỏ khỏi đề"
                            className="w-7 h-7 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center"><Trash2 className="w-4 h-4" /></button>
                        </div>
                      </div>
                      {open && (
                        <div className="pl-[3.75rem] sm:pl-[4.75rem] pt-2.5 slide-in">
                          <OptionList dapan={it.q.dapan} compact />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </Panel>
        </div>
      )}

      {/* ═════════ THANH HÀNH ĐỘNG DƯỚI CÙNG ═════════ */}
      <div className="sticky bottom-0 pt-4 -mb-2 bg-gradient-to-t from-[#f8fafc] via-[#f8fafc] to-transparent z-10">
        {error && (
          <p className="mb-2 text-xs text-rose-700 bg-rose-50 border border-rose-100 rounded-xl px-3.5 py-2.5 flex gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" /> <span className="flex-1">{error}</span>
            <button type="button" onClick={() => setError('')} aria-label="Đóng" className="text-rose-400 hover:text-rose-700"><X className="w-4 h-4" /></button>
          </p>
        )}
        {notice && !error && (
          <p className={`slide-in mb-2 text-xs rounded-xl px-3.5 py-2.5 flex gap-2 border ${
            notice.tone === 'warn' ? 'text-amber-800 bg-amber-50 border-amber-100' : 'text-emerald-800 bg-emerald-50 border-emerald-100'
          }`}>
            {notice.tone === 'warn' ? <AlertTriangle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
            {notice.text}
          </p>
        )}
        <div className="card px-4 py-3 flex items-center gap-3 shadow-lg shadow-slate-900/5">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="text-xs text-slate-500 truncate">
              <Sparkles className="w-3.5 h-3.5 inline -mt-0.5 mr-1 text-indigo-500" />
              <b className="text-slate-900 text-sm tabular-nums">{total}</b> / {MAX_CAU} câu
              <span className="hidden sm:inline text-slate-400"> · {selected.size} ngân hàng · {customs.length} tự soạn</span>
              {savedAt && (
                <span className="hidden md:inline-flex items-center gap-1 ml-3 text-emerald-600">
                  <Save className="w-3 h-3" /> Đã lưu nháp {hhmm(savedAt)}
                </span>
              )}
            </div>
            <div className="progress-track !h-1"><div className="progress-fill" style={{ width: `${Math.min(100, (total / MAX_CAU) * 100)}%` }} /></div>
          </div>

          {step === 1 ? (
            <Link to="/on-tap?tab=dethi" className="btn-secondary !py-2.5">Huỷ</Link>
          ) : (
            <button type="button" onClick={() => goTo(step - 1)} className="btn-secondary !py-2.5">
              <ArrowLeft className="w-4 h-4" /> Quay lại
            </button>
          )}

          {step < 3 ? (
            <button type="button" onClick={() => goTo(step + 1)} className="btn-primary">
              Tiếp tục <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button type="button" onClick={submit} disabled={submitting || !ready} className="btn-primary">
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <FilePlus2 className="w-4 h-4" />}
              Tạo đề ({total} câu)
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
