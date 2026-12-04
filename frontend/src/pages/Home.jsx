import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3, Bot, BookOpen, CheckCircle2, Clock, Compass, GraduationCap, LogIn, Mail,
  RefreshCw, Rocket, School, ShieldCheck, Sparkles, UserCog, UserPlus,
} from 'lucide-react';
import { publicService } from '../services/publicService';

const REFRESH_MS = 60_000; // tự đồng bộ lại số liệu mỗi phút

const FEATURES = [
  { icon: Bot, color: 'bg-indigo-100 text-indigo-600', title: 'Hỏi đáp RAG từ bài giảng',
    text: 'Trợ lý AI truy xuất chính xác đoạn văn bản từ slide bài giảng, trả lời kèm trích dẫn trang cụ thể — không bịa đặt.' },
  { icon: Sparkles, color: 'bg-purple-100 text-purple-600', title: 'Sinh câu hỏi tự động bằng AI',
    text: 'Giảng viên tải lên tài liệu — AI tự động trích xuất và sinh bộ câu hỏi trắc nghiệm đa cấp độ để đưa vào ngân hàng câu hỏi.' },
  { icon: Compass, color: 'bg-emerald-100 text-emerald-600', title: 'Gợi ý lộ trình cá nhân hóa',
    text: 'Phân tích điểm số và lịch sử làm bài để phát hiện điểm yếu, đề xuất chủ đề ôn tập ưu tiên cho từng sinh viên.' },
  { icon: Clock, color: 'bg-amber-100 text-amber-600', title: 'Làm bài ôn tập trực tuyến',
    text: 'Bài ôn tập có đồng hồ bấm giờ, kiểm tra đáp án ngay từng câu và nút giải thích đáp án bằng AI ngay trong quá trình làm bài.' },
  { icon: ShieldCheck, color: 'bg-rose-100 text-rose-600', title: 'Bảo mật dữ liệu nội bộ',
    text: 'Toàn bộ mô hình AI và dữ liệu chạy 100% trên máy chủ nhà trường — không có dữ liệu nào gửi ra bên ngoài.' },
  { icon: BarChart3, color: 'bg-teal-100 text-teal-600', title: 'Thống kê & Báo cáo học tập',
    text: 'Giảng viên theo dõi tiến độ từng sinh viên, phân tích chủ đề hay gặp khó khăn để điều chỉnh kế hoạch giảng dạy.' },
];

const STEPS = [
  ['indigo', 'Tải lên tài liệu', 'Giảng viên tải lên slide PDF, DOCX, PPTX vào hệ thống một cách dễ dàng.'],
  ['purple', 'Lập chỉ mục AI', 'Hệ thống tự động trích xuất, chia nhỏ nội dung và lưu vào kho vector để tìm kiếm nhanh.'],
  ['emerald', 'Sinh viên hỏi đáp', 'Sinh viên đặt câu hỏi, hệ thống tìm đoạn văn liên quan và gửi tới mô hình AI để trả lời.'],
  ['amber', 'Nhận câu trả lời', 'Kết quả trả về kèm trích dẫn trang slide cụ thể, sinh viên có thể đánh giá phản hồi.'],
];
const STEP_COLOR = {
  indigo: 'bg-indigo-100 text-indigo-600 border-indigo-200',
  purple: 'bg-purple-100 text-purple-600 border-purple-200',
  emerald: 'bg-emerald-100 text-emerald-600 border-emerald-200',
  amber: 'bg-amber-100 text-amber-600 border-amber-200',
};

const ROLES = [
  { key: 'sv', icon: GraduationCap, title: 'Sinh Viên', tone: 'indigo',
    box: 'from-white to-indigo-50/40 border-indigo-100', ico: 'bg-indigo-100 text-indigo-600', tick: 'text-indigo-500',
    items: ['Ôn tập theo chủ đề bám sát giáo trình', 'Hỏi đáp AI với trích dẫn từng trang slide', 'Nhận gợi ý ôn tập cá nhân hóa', 'Xem lịch sử & kết quả ôn tập chi tiết'],
    cta: { to: '/login?mode=register', label: 'Đăng ký sinh viên →', cls: 'btn-primary' } },
  { key: 'gv', icon: UserCog, title: 'Giảng Viên', tone: 'emerald', popular: true,
    box: 'from-white to-emerald-50/40 border-emerald-100 ring-2 ring-emerald-200/50', ico: 'bg-emerald-100 text-emerald-600', tick: 'text-emerald-500',
    items: ['Tải lên và quản lý tài liệu học phần', 'Sinh câu hỏi tự động từ slide bằng AI', 'Duyệt, chỉnh sửa câu hỏi trước khi đưa vào đề', 'Theo dõi tiến độ & kết quả sinh viên'],
    cta: { to: '/login?mode=register', label: 'Đăng ký giảng viên →', cls: 'btn-success' } },
  { key: 'ad', icon: ShieldCheck, title: 'Quản Trị Viên', tone: 'purple',
    box: 'from-white to-purple-50/40 border-purple-100', ico: 'bg-purple-100 text-purple-600', tick: 'text-purple-500',
    items: ['Quản lý toàn bộ tài khoản hệ thống', 'Phân quyền truy cập theo từng vai trò', 'Cấu hình và giám sát dịch vụ AI', 'Quản lý kho tri thức Vector DB'],
    cta: { to: '/login', label: 'Đăng nhập quản trị →', cls: 'btn-secondary border-purple-200 text-purple-700' } },
];

const fmt = (n) => (n === null || n === undefined ? '—' : n.toLocaleString('vi-VN'));

export default function Home() {
  const [stats, setStats] = useState(null);
  const [status, setStatus] = useState('loading'); // loading | ok | error
  const [scrolled, setScrolled] = useState(false);

  const sync = useCallback(async () => {
    setStatus((s) => (s === 'ok' ? s : 'loading'));
    try {
      setStats(await publicService.thongKe());
      setStatus('ok');
    } catch {
      setStatus((s) => (s === 'ok' ? s : 'error')); // đã có số liệu cũ thì giữ nguyên, không nháy lỗi
    }
  }, []);

  useEffect(() => {
    sync();
    const t = setInterval(sync, REFRESH_MS);
    return () => clearInterval(t);
  }, [sync]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const roleStat = { sv: stats?.sinhVien, gv: stats?.giangVien };
  const syncedAt = stats?.capNhatLuc
    ? new Date(stats.capNhatLuc).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
    : null;

  return (
    <div className="min-h-screen">
      {/* NAVBAR */}
      <nav className={`landing-nav ${scrolled ? 'scrolled' : ''}`}>
        <div className="max-w-6xl mx-auto px-5 md:px-8 h-16 flex items-center justify-between">
          <a href="#top" className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center text-white shadow-sm">
              <GraduationCap className="w-5 h-5" />
            </div>
            <span className="font-extrabold text-[18px] tracking-tight text-slate-900">EduSmart</span>
            <span className="badge badge-indigo hidden sm:inline-flex">AI Tutor</span>
          </a>
          <div className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#features" className="hover:text-indigo-600 transition">Tính năng</a>
            <a href="#how-it-works" className="hover:text-indigo-600 transition">Cách hoạt động</a>
            <a href="#roles" className="hover:text-indigo-600 transition">Dành cho ai</a>
            <a href="#contact" className="hover:text-indigo-600 transition">Liên hệ</a>
          </div>
          <div className="flex items-center gap-2.5">
            <Link to="/login" className="btn-secondary text-xs px-4 py-2"><LogIn className="w-3.5 h-3.5" />Đăng nhập</Link>
            <Link to="/login?mode=register" className="btn-primary text-xs px-4 py-2"><UserPlus className="w-3.5 h-3.5" />Đăng ký miễn phí</Link>
          </div>
        </div>
      </nav>

      {/* HERO */}
      <section id="top" className="hero-gradient pt-24 pb-20 md:pt-32 md:pb-28 relative overflow-hidden">
        <div className="absolute top-12 right-10 w-80 h-80 bg-indigo-200/30 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-8 left-8 w-56 h-56 bg-purple-200/30 rounded-full blur-3xl pointer-events-none" />
        <div className="max-w-6xl mx-auto px-5 md:px-8 text-center relative z-10 space-y-7">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-indigo-100 border border-indigo-200 text-xs font-semibold text-indigo-700">
            <Sparkles className="w-3.5 h-3.5" />
            Hệ thống AI hỗ trợ học tập thế hệ mới
          </div>
          <h1 className="text-4xl md:text-5xl lg:text-[3.4rem] font-extrabold text-slate-900 leading-tight tracking-tight max-w-4xl mx-auto">
            Ôn Tập Thông Minh Hơn<br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-600 to-purple-600">Cùng Trợ Lý AI RAG</span>
          </h1>
          <p className="text-base md:text-lg text-slate-600 leading-relaxed max-w-2xl mx-auto">
            Hệ thống đối chiếu trực tiếp nội dung bài giảng, tự động sinh câu hỏi trắc nghiệm và gợi ý lộ trình học tập cá nhân hóa — hoàn toàn chạy cục bộ, bảo mật tuyệt đối.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Link to="/login?mode=register" className="btn-primary px-7 py-3 text-sm rounded-xl shadow-lg shadow-indigo-600/20"><Rocket className="w-4 h-4" />Bắt đầu miễn phí ngay</Link>
            <Link to="/login" className="btn-secondary px-6 py-3 text-sm rounded-xl"><LogIn className="w-4 h-4" />Vào hệ thống</Link>
          </div>

          {/* Số liệu đồng bộ từ database */}
          <div className="pt-6 space-y-3">
            <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-xs text-slate-500">
              {[
                ['bg-emerald-500', stats?.sinhVien, 'Sinh viên đang dùng'],
                ['bg-indigo-500', stats?.cauHoi, 'Câu hỏi trong ngân hàng'],
                ['bg-amber-500', stats?.taiLieu, 'Tài liệu đã lập chỉ mục'],
                ['bg-purple-500', stats?.tiLeHuuIch, 'Hài lòng câu trả lời AI', '%'],
              ].map(([dot, val, label, suffix]) => (
                <div key={label} className="flex items-center gap-2">
                  <div className={`w-2 h-2 rounded-full ${dot}`} />
                  <span>
                    <strong className={`text-slate-800 font-bold ${status === 'loading' ? 'animate-pulse' : ''}`}>
                      {status === 'loading' ? '···' : `${fmt(val)}${val != null && suffix ? suffix : ''}`}
                    </strong>{' '}{label}
                  </span>
                </div>
              ))}
            </div>
            <button
              onClick={sync}
              className="inline-flex items-center gap-1.5 text-[13px] text-slate-400 hover:text-indigo-600 transition"
              title="Đồng bộ lại số liệu"
            >
              <RefreshCw className={`w-3 h-3 ${status === 'loading' ? 'animate-spin' : ''}`} />
              {status === 'error' ? 'Chưa kết nối được máy chủ — bấm để thử lại'
                : syncedAt ? `Đồng bộ lúc ${syncedAt}` : 'Đang đồng bộ dữ liệu…'}
            </button>
          </div>
        </div>
      </section>

      {/* TÍNH NĂNG */}
      <section id="features" className="py-20 bg-white">
        <div className="max-w-6xl mx-auto px-5 md:px-8">
          <div className="text-center mb-14">
            <span className="badge badge-indigo mb-3">Tính năng</span>
            <h2 className="text-3xl font-extrabold text-slate-900 tracking-tight">Công nghệ AI tích hợp sâu vào học tập</h2>
            <p className="text-sm text-slate-500 mt-3 max-w-xl mx-auto">Không chỉ là chatbot — EduSmart đọc hiểu tài liệu bài giảng của bạn và trả lời có trích dẫn cụ thể từng trang slide.</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {FEATURES.map(({ icon: Icon, color, title, text }) => (
              <div key={title} className="card card-hover p-6 space-y-4">
                <div className={`feature-icon ${color}`}><Icon className="w-6 h-6" /></div>
                <h3 className="font-bold text-slate-900">{title}</h3>
                <p className="text-sm text-slate-600 leading-relaxed">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* QUY TRÌNH */}
      <section id="how-it-works" className="py-20 bg-slate-50">
        <div className="max-w-6xl mx-auto px-5 md:px-8">
          <div className="text-center mb-14">
            <span className="badge badge-purple mb-3">Quy trình</span>
            <h2 className="text-3xl font-extrabold text-slate-900 tracking-tight">Hệ thống hoạt động như thế nào?</h2>
            <p className="text-sm text-slate-500 mt-3">Từ tài liệu giảng viên tới câu trả lời cho sinh viên — chỉ trong vài giây.</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            {STEPS.map(([c, title, text], i) => (
              <div key={title} className="text-center space-y-3">
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center mx-auto border-2 text-lg font-extrabold ${STEP_COLOR[c]}`}>{i + 1}</div>
                <h4 className="font-bold text-slate-900 text-sm">{title}</h4>
                <p className="text-xs text-slate-500 leading-relaxed">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* VAI TRÒ */}
      <section id="roles" className="py-20 bg-white">
        <div className="max-w-6xl mx-auto px-5 md:px-8">
          <div className="text-center mb-14">
            <span className="badge badge-emerald mb-3">Dành cho ai</span>
            <h2 className="text-3xl font-extrabold text-slate-900 tracking-tight">Phù hợp với từng vai trò trong trường học</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {ROLES.map((r) => (
              <div key={r.key} className={`card p-7 space-y-5 bg-gradient-to-br ${r.box}`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className={`w-11 h-11 rounded-2xl flex items-center justify-center ${r.ico}`}><r.icon className="w-6 h-6" /></div>
                    <div>
                      <h3 className="font-bold text-slate-900">{r.title}</h3>
                      {roleStat[r.key] != null && (
                        <span className={`badge badge-${r.tone} text-[12px]`}>{fmt(roleStat[r.key])} tài khoản</span>
                      )}
                    </div>
                  </div>
                  {r.popular && <span className="badge badge-amber text-[12px]">Phổ biến</span>}
                </div>
                <ul className="space-y-2 text-sm text-slate-600">
                  {r.items.map((it) => (
                    <li key={it} className="flex items-start gap-2">
                      <CheckCircle2 className={`w-4 h-4 shrink-0 mt-0.5 ${r.tick}`} />{it}
                    </li>
                  ))}
                </ul>
                <Link to={r.cta.to} className={`${r.cta.cls} w-full text-xs py-2.5`}>{r.cta.label}</Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* LIÊN HỆ / FOOTER */}
      <section id="contact" className="py-16 bg-slate-900 text-white">
        <div className="max-w-6xl mx-auto px-5 md:px-8 grid grid-cols-1 md:grid-cols-3 gap-10">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center"><GraduationCap className="w-5 h-5 text-white" /></div>
              <span className="font-extrabold text-lg">EduSmart</span>
            </div>
            <p className="text-sm text-slate-400 leading-relaxed">Nền tảng ôn tập thông minh ứng dụng AI RAG — Đồ án Nhóm 02, Học kỳ I 2026–2027.</p>
            <div className="text-xs text-slate-500">© 2026 EduSmart. Dành cho mục đích học thuật.</div>
          </div>
          <div>
            <h4 className="font-bold mb-4 text-sm">Tính năng</h4>
            <ul className="space-y-2 text-sm text-slate-400">
              <li>Hỏi đáp AI từ bài giảng</li><li>Sinh câu hỏi tự động</li><li>Ôn tập cá nhân hóa</li><li>Quản lý kho tri thức</li>
            </ul>
          </div>
          <div>
            <h4 className="font-bold mb-4 text-sm">Thông tin nhóm</h4>
            <ul className="space-y-2 text-sm text-slate-400">
              <li className="flex items-center gap-2"><Mail className="w-3.5 h-3.5" /> nhom02@edusmart.ai</li>
              <li className="flex items-center gap-2"><School className="w-3.5 h-3.5" /> Học viện Hàng không Việt Nam</li>
              <li className="flex items-center gap-2"><BookOpen className="w-3.5 h-3.5" /> Khoa CNTT – Bộ môn CNTT</li>
            </ul>
            <div className="mt-5 flex gap-2">
              <Link to="/login" className="btn-secondary text-xs px-4 py-2">Đăng nhập</Link>
              <Link to="/login?mode=register" className="btn-primary text-xs px-4 py-2">Đăng ký</Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
