import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Play, CheckCircle2, Award, Target, Clock, ChevronRight, Sparkles, Flame, BookOpen,
  Compass, Timer, TrendingUp, AlertTriangle,
} from 'lucide-react';
import { studentService } from '../../services/studentService';
import { useAuth } from '../../context/AuthContext';
import { useStored } from '../components/recommend/useStored';
import FocusTimer from '../components/recommend/FocusTimer';
import { ScoreTrend } from '../components/dashboard/widgets';
import { diemTone, fmtDateTime, lamBaiUrl } from '../../utils/format';

// loai do /api/student/dashboard trả về (CSDL mới): noidung = noi_dung_on_tap, chude = chu_de
const LOAI = {
  noidung: { label: 'Bài ôn tập', cls: 'badge-indigo' },
  chude: { label: 'Chủ đề', cls: 'badge-amber' },
};

const greeting = () => {
  const h = new Date().getHours();
  return h < 11 ? 'Chào buổi sáng' : h < 14 ? 'Chào buổi trưa' : h < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';
};

const fmt = (v, suffix = '') => (v === null || v === undefined ? '—' : `${v}${suffix}`);

function StatCard({ icon: Icon, tone, label, value, sub }) {
  return (
    <div className="card card-hover p-4 flex items-center gap-3.5">
      <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${tone}`}>
        <Icon className="w-5 h-5" />
      </div>
      <div className="min-w-0">
        <div className="text-[0.8125rem] text-slate-500 font-medium">{label}</div>
        <div className="text-2xl font-extrabold leading-tight tracking-tight">{value}</div>
        {sub && <div className="text-[0.75rem] text-slate-400 truncate">{sub}</div>}
      </div>
    </div>
  );
}

function SectionHead({ icon: Icon, title, to, linkLabel = 'Xem tất cả' }) {
  return (
    <div className="flex items-center justify-between mb-4">
      <h2 className="text-sm font-bold inline-flex items-center gap-2">
        {Icon && <Icon className="w-4 h-4 text-indigo-500" />}{title}
      </h2>
      {to && (
        <Link to={to} className="text-xs font-bold text-indigo-600 hover:underline inline-flex items-center">
          {linkLabel}<ChevronRight className="w-3.5 h-3.5" />
        </Link>
      )}
    </div>
  );
}

const toneByRate = (p) => (p >= 80 ? ['bg-emerald-500', 'text-emerald-600'] : p >= 60 ? ['bg-amber-500', 'text-amber-600'] : ['bg-rose-500', 'text-rose-600']);

export default function StudentDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [goal] = useStored('sv_muc_tieu_tuan', 3); // số bài ôn mỗi tuần (lưu trên trình duyệt)
  const [showTimer, setShowTimer] = useState(false);

  useEffect(() => {
    let cancelled = false;
    studentService
      .dashboard()
      .then((r) => !cancelled && setData(r))
      .catch((e) => !cancelled && setError(e.message));
    return () => { cancelled = true; };
  }, []);

  const tk = data?.thongKe;
  const recent = data ? data.ketQuaGanDay : null; // null = đang tải
  const firstName = (user?.fullname || '').trim().split(/\s+/).slice(-1)[0];
  const today = new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
  const weekDone = data?.baiTuanNay ?? 0;
  const goalLeft = Math.max(0, goal - weekDone);
  const chuoi = data?.chuoiNgay ?? 0;

  return (
    <>
      {/* ── Banner chào mừng ── */}
      <div className="relative overflow-hidden p-6 md:p-8 rounded-3xl bg-indigo-600 text-white shadow-lg shadow-indigo-600/20">
        <div className="absolute -right-12 -top-16 w-60 h-60 rounded-full bg-white/10 blur-sm" />
        <div className="absolute left-1/3 -top-10 w-32 h-32 rounded-full bg-sky-300/10 blur-2xl" />

        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2.5">
            <p className="text-indigo-200 text-base font-medium inline-flex items-center gap-1.5 capitalize">
              <Sparkles className="w-4 h-4" /> {greeting()} · {today}
            </p>
            <h1 className="text-3xl font-extrabold tracking-tight">{firstName ? `Chào ${firstName}!` : 'Xin chào!'}</h1>
            <p className="text-base text-indigo-100 max-w-lg leading-relaxed">
              {!data
                ? 'Đang chuẩn bị không gian học của bạn…'
                : tk && tk.baiHoanThanh > 0
                  ? goalLeft > 0
                    ? `Tuần này bạn đã ôn ${weekDone}/${goal} bài. Chỉ còn ${goalLeft} bài nữa là đạt mục tiêu!`
                    : `Tuyệt vời! Bạn đã đạt mục tiêu tuần này (${weekDone}/${goal} bài). Làm thêm để giữ phong độ nhé.`
                  : 'Hệ thống đã chuẩn bị câu hỏi bám sát bài giảng. Hãy bắt đầu ôn luyện hôm nay!'}
            </p>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                onClick={() => navigate('/on-tap')}
                className="flex items-center gap-2 px-5 py-3 rounded-xl bg-white text-indigo-700 hover:bg-indigo-50 font-bold text-base shadow-md transition"
              >
                <Play className="w-5 h-5 fill-current" />Làm bài ôn tập ngay
              </button>
              <Link
                to="/goi-y"
                className="flex items-center gap-2 px-4 py-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 font-semibold text-base transition"
              >
                <Compass className="w-5 h-5" />Xem gợi ý cho tôi
              </Link>
            </div>
          </div>

          {/* Streak */}
          <div className="relative flex items-center gap-4 px-5 py-4 rounded-2xl bg-white/10 border border-white/15 backdrop-blur-sm self-start lg:self-auto">
            <div className={`w-14 h-14 rounded-2xl flex items-center justify-center ${chuoi > 0 ? 'bg-gradient-to-br from-amber-400 to-orange-500 shadow-lg shadow-orange-500/30' : 'bg-white/10'}`}>
              <Flame className={`w-7 h-7 ${chuoi > 0 ? 'text-white' : 'text-indigo-200'}`} />
            </div>
            <div>
              <div className="text-3xl font-extrabold leading-none">{data ? chuoi : '…'}<span className="text-base font-semibold text-indigo-200 ml-1">ngày</span></div>
              <div className="text-sm text-indigo-200 mt-1">
                {!data ? '' : chuoi === 0 ? 'Học hôm nay để bắt đầu chuỗi' : data.hocHomNay ? 'Chuỗi ngày học liên tiếp 🔥' : 'Học hôm nay để giữ chuỗi!'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {error && <p className="text-sm text-rose-600">{error}</p>}

      {data?.chuaCoLop && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 leading-relaxed">
          <b>Tài khoản chưa được xếp vào lớp / môn học nào.</b> Nội dung ôn tập chỉ hiển thị theo môn của lớp
          bạn đang học, nên các số liệu bên dưới đang trống. Hãy liên hệ giảng viên hoặc quản trị viên để được thêm vào lớp.
        </div>
      )}

      {/* ── Thống kê ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={CheckCircle2} tone="bg-indigo-50 text-indigo-600"
          label="Bài ôn tập hoàn thành" value={tk ? fmt(tk.baiHoanThanh) : '…'} sub={data ? `${data.soMon} môn đang học` : ''} />
        <StatCard icon={Award} tone="bg-emerald-50 text-emerald-600"
          label="Điểm trung bình" value={tk ? fmt(tk.diemTrungBinh) : '…'} sub="Thang điểm 10" />
        <StatCard icon={Target} tone="bg-sky-50 text-sky-600"
          label="Tỉ lệ trả lời đúng" value={tk ? fmt(tk.tiLeDung, '%') : '…'} sub="Trên mọi lượt đã nộp" />
        <StatCard icon={Sparkles} tone="bg-purple-50 text-purple-600"
          label="Câu hỏi đã hỏi AI" value={tk ? fmt(tk.soCauHoiAI) : '…'} sub="Trợ lý AI RAG" />
      </div>

      {/* ── Hàng 1: đề xuất (rộng) + kết quả gần đây ── */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 items-stretch">
        <div className="xl:col-span-2 min-w-0">
          {/* Bài ôn tập đề xuất */}
          <div className="card p-6 h-full">
            <SectionHead icon={BookOpen} title="Bài ôn tập đề xuất" to="/on-tap" />
            {!data && !error && <p className="text-xs text-slate-400">Đang tải...</p>}
            {data && data.deXuat.length === 0 && (
              <p className="text-xs text-slate-400">
                {data.chuaCoLop
                  ? 'Chưa có môn học nào để đề xuất nội dung ôn tập.'
                  : 'Giảng viên chưa đăng nội dung ôn tập mới cho các môn của bạn.'}
              </p>
            )}
            <div className="space-y-2.5">
              {data?.deXuat?.map((t) => {
                const l = LOAI[t.loai];
                return (
                  <div
                    key={`${t.loai}-${t.id}`}
                    className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 card-hover"
                  >
                    <div className="min-w-0">
                      <div className="text-[0.9375rem] font-bold truncate">{t.ten}</div>
                      <div className="flex items-center gap-2 mt-1">
                        {l && <span className={`badge ${l.cls}`}>{l.label}</span>}
                        <span className="text-[0.8125rem] text-slate-400 truncate">{t.tenmon} · {t.so_cau} câu</span>
                      </div>
                    </div>
                    <button
                      onClick={() => navigate(lamBaiUrl(t.loai, t.id))}
                      disabled={!t.so_cau}
                      className="btn-primary text-[0.8125rem] !py-1.5 !px-3 shrink-0"
                    >
                      Làm bài
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        <div className="min-w-0">
          {/* Kết quả gần đây */}
          <div className="card p-6 h-full">
            <SectionHead icon={Clock} title="Kết quả gần đây" to="/ket-qua" />
            {recent === null && <p className="text-xs text-slate-400">Đang tải...</p>}
            {recent && recent.length === 0 && (
              <div className="text-center py-6 space-y-2">
                <div className="w-11 h-11 rounded-2xl bg-slate-50 text-slate-400 flex items-center justify-center mx-auto">
                  <Clock className="w-5 h-5" />
                </div>
                <p className="text-xs text-slate-400">Bạn chưa nộp bài ôn tập nào.</p>
              </div>
            )}
            <div className="space-y-1">
              {recent?.map((r) => (
                <Link
                  key={r.id}
                  to={`/ket-qua/on-tap/${r.id}`}
                  className="flex items-center gap-3 p-2.5 -mx-2.5 rounded-xl hover:bg-slate-50 transition"
                >
                  <div className={`w-11 h-11 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center text-sm font-extrabold shrink-0 ${diemTone(r.diem === null ? null : Number(r.diem))}`}>
                    {fmt(r.diem === null || r.diem === undefined ? null : Number(r.diem))}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold truncate">{r.tieu_de}</div>
                    <div className="text-[0.8125rem] text-slate-400 truncate">
                      {r.so_dung}/{r.so_cau} câu · {fmtDateTime(r.created_at)}
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ── Hàng 2: xu hướng điểm + chủ đề cần củng cố (2 cột bằng nhau) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        <div className="card p-6">
          <SectionHead icon={TrendingUp} title="Xu hướng điểm" to="/ket-qua" linkLabel="Chi tiết" />
          {!data ? <p className="text-xs text-slate-400">Đang tải...</p> : <ScoreTrend data={data.xuHuongDiem} />}
        </div>

        <div className="card p-6">
          <SectionHead icon={AlertTriangle} title="Chủ đề cần củng cố" to="/goi-y" linkLabel="Gợi ý" />
          {!data && <p className="text-xs text-slate-400">Đang tải...</p>}
          {data && data.chuDeYeu.length === 0 && (
            <p className="text-xs text-slate-400 leading-relaxed">
              Chưa đủ dữ liệu. Làm thêm vài bài ôn tập để hệ thống chỉ ra chủ đề bạn cần ôn kỹ hơn.
            </p>
          )}
          <div className="space-y-3.5">
            {data?.chuDeYeu.map((c) => {
              const [bar, txt] = toneByRate(c.ti_le_dung);
              return (
                <div key={c.id}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-semibold truncate">{c.ten}</span>
                    <span className={`text-xs font-extrabold ${txt}`}>{c.ti_le_dung}%</span>
                  </div>
                  <div className="text-[0.75rem] text-slate-400 truncate mb-1">{c.tenmon} · đúng {c.so_dung}/{c.so_luot}</div>
                  <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div className={`h-full rounded-full ${bar} transition-all duration-700`} style={{ width: `${c.ti_le_dung}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── Đồng hồ Pomodoro (thu gọn) ── */}
      <div>
        <button
          onClick={() => setShowTimer((v) => !v)}
          className="inline-flex items-center gap-2 text-xs font-bold text-indigo-600 hover:underline"
        >
          <Timer className="w-4 h-4" />
          {showTimer ? 'Ẩn đồng hồ tập trung' : 'Mở đồng hồ tập trung Pomodoro'}
        </button>
        {showTimer && <div className="mt-3 max-w-md"><FocusTimer /></div>}
      </div>
    </>
  );
}
