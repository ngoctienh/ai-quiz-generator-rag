import { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BookOpen,
  BookOpenText,
  Bot,
  ChartNoAxesCombined,
  Check,
  ChevronDown,
  CircleHelp,
  ClipboardList,
  FileQuestion,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Search,
  ShieldCheck,
  Sparkles,
  UserRound,
  Users,
  X
} from 'lucide-react';
import { api } from './services/api.js';
import ManagementPage from './pages/ManagementPage.jsx';
import DocumentsPage from './pages/DocumentsPage.jsx';
import TeacherContentPage from './pages/TeacherContentPage.jsx';
import TeacherResultsPage from './pages/TeacherResultsPage.jsx';
import TeacherAnalyticsPage from './pages/TeacherAnalyticsPage.jsx';
import ProfilePage from './pages/ProfilePage.jsx';
import './styles/teacher-navigation.css';

const roleLabels = { teacher: 'Giảng viên' };
const navItems = [
  { id: 'home', label: 'Tổng quan', icon: LayoutDashboard, roles: ['teacher'] },
  { id: 'manage', label: 'Ngân hàng câu hỏi', icon: FileQuestion, roles: ['teacher'] },
  { id: 'learning-content', label: 'Nội dung ôn tập', icon: BookOpenText, roles: ['teacher'] },
  { id: 'documents', label: 'Tài liệu học phần', icon: BookOpen, roles: ['teacher'] },
  { id: 'results', label: 'Kết quả sinh viên', icon: ClipboardList, roles: ['teacher'] },
  { id: 'analytics', label: 'Thống kê & Truy vấn AI', icon: ChartNoAxesCombined, roles: ['teacher'] },
  { id: 'profile', label: 'Hồ sơ giảng viên', icon: UserRound, roles: ['teacher'] }
];

export default function App() {
  const [user, setUser] = useState(null);
  const [page, setPage] = useState('home');
  const [loading, setLoading] = useState(Boolean(sessionStorage.getItem('edusmart_token')));
  const [notice, setNotice] = useState('');
  const [quickSearch, setQuickSearch] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const handleUnauthorized = () => {
      setUser(null);
      setNotice('Phiên đăng nhập đã hết hạn hoặc bị thu hồi. Vui lòng đăng nhập lại.');
    };
    window.addEventListener('edusmart:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('edusmart:unauthorized', handleUnauthorized);
  }, []);

  useEffect(() => {
    if (!sessionStorage.getItem('edusmart_token')) return;
    api('/auth/me')
      .then(({ user: profile }) => {
        if (profile.role !== 'teacher') throw new Error('Hệ thống hiện chỉ dành cho giảng viên.');
        setUser(profile);
      })
      .catch(() => sessionStorage.removeItem('edusmart_token'))
      .finally(() => setLoading(false));
  }, []);

  const signOut = async () => {
    try {
      await api('/auth/logout', { method: 'POST', body: '{}' });
    } catch {
      // Ignore logout network errors
    }
    sessionStorage.removeItem('edusmart_token');
    setUser(null);
    setPage('home');
  };

  const navigate = (nextPage) => {
    setPage(nextPage);
    setMobileMenuOpen(false);
  };

  function handleQuickSearch(event) {
    event.preventDefault();
    const term = quickSearch.trim().toLocaleLowerCase('vi');
    if (!term) return;
    if (term.includes('tài liệu') || term.includes('pdf') || term.includes('rag')) setPage('documents');
    else if (term.includes('kết quả') || term.includes('sinh viên') || term.includes('điểm')) setPage('results');
    else if (term.includes('thống kê') || term.includes('ai') || term.includes('báo cáo')) setPage('analytics');
    else if (term.includes('ôn tập') || term.includes('chủ đề') || term.includes('học liệu')) setPage('learning-content');
    else if (term.includes('hồ sơ') || term.includes('mật khẩu') || term.includes('cá nhân')) setPage('profile');
    else setPage('manage');
  }

  if (loading) {
    return (
      <div className="loading-screen">
        <div className="loader" />
        Đang tải không gian giảng viên...
      </div>
    );
  }
  if (!user) return <AuthScreen onLogin={setUser} setNotice={setNotice} notice={notice} />;

  return (
    <div className={`app-shell ${mobileMenuOpen ? 'mobile-open' : ''}`}>
      {mobileMenuOpen && (
        <div
          className="mobile-backdrop"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}
      <aside className={`sidebar ${mobileMenuOpen ? 'show-mobile' : ''}`}>
        <div className="brand">
          <div className="brand-mark">
            <GraduationCap size={21} />
          </div>
          <span>
            edusmart<span className="brand-dot">.</span>
          </span>
          {mobileMenuOpen && (
            <button
              className="icon-button mobile-close-btn"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Đóng menu"
              style={{ marginLeft: 'auto', background: 'transparent', border: 'none', color: 'inherit', cursor: 'pointer' }}
            >
              <X size={20} />
            </button>
          )}
        </div>
        <div className="workspace-label">KHÔNG GIAN GIẢNG VIÊN</div>
        <nav>
          {navItems
            .filter((item) => item.roles.includes(user.role))
            .map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                className={`nav-item ${page === id ? 'active' : ''}`}
                onClick={() => navigate(id)}
              >
                <Icon size={18} strokeWidth={1.9} />
                <span>{label}</span>
                {id === 'analytics' && <span className="nav-pill">AI</span>}
              </button>
            ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card">
            <div className="help-icon">
              <CircleHelp size={17} />
            </div>
            <b>Trợ lý RAG & Ngân hàng đề</b>
            <span>Tải tài liệu học phần để AI lập chỉ mục và sinh câu hỏi nháp tự động</span>
            <button onClick={() => navigate('documents')}>
              Tài liệu RAG <ArrowRight size={13} />
            </button>
          </div>
          <div className="sidebar-foot">KHÔNG GIAN GIẢNG VIÊN · NHÓM 02</div>
        </div>
      </aside>
      <main className="main-column">
        <header className="topbar">
          <div className="topbar-left" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button
              type="button"
              className="mobile-menu-toggle"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="Mở menu điều hướng"
              style={{ display: 'none', background: 'transparent', border: 'none', color: 'var(--text, #333)', cursor: 'pointer', padding: '4px' }}
            >
              <Menu size={22} />
            </button>
            <div className="crumb">
              Không gian giảng viên <span>/</span> {pageTitle(page)}
            </div>
          </div>
          <div className="top-actions">
            <form className="searchbox" onSubmit={handleQuickSearch}>
              <Search size={15} />
              <input
                aria-label="Tìm nhanh chức năng"
                placeholder="Tìm câu hỏi, tài liệu, kết quả..."
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
              />
            </form>
            <button
              type="button"
              className="user-menu"
              onClick={() => setPage('profile')}
              title="Xem hồ sơ giảng viên"
            >
              <div className="avatar">{initials(user.fullname)}</div>
              <div>
                <b>{user.fullname}</b>
                <small>{user.code ? `${user.code} · ${roleLabels[user.role]}` : roleLabels[user.role]}</small>
              </div>
              <ChevronDown size={15} />
            </button>
            <button className="icon-button logout" title="Đăng xuất" onClick={signOut}>
              <LogOut size={17} />
            </button>
          </div>
        </header>
        {notice && (
          <div className="toast" role="status">
            <span>{notice}</span>
            <button onClick={() => setNotice('')}>
              <X size={15} />
            </button>
          </div>
        )}
        <div className="page-content">
          {page === 'home' && <ManagementDashboard user={user} onNavigate={setPage} />}
          {page === 'manage' && <ManagementPage />}
          {page === 'documents' && <DocumentsPage onNavigate={setPage} />}
          {page === 'learning-content' && <TeacherContentPage />}
          {page === 'results' && <TeacherResultsPage />}
          {page === 'analytics' && <TeacherAnalyticsPage />}
          {page === 'profile' && <ProfilePage user={user} onUpdated={setUser} />}
        </div>
      </main>
    </div>
  );
}

function AuthScreen({ onLogin, notice, setNotice }) {
  const [mode, setMode] = useState('login'); // 'login' | 'forgot' | 'reset'
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [infoMessage, setInfoMessage] = useState('');

  async function submitLogin(event) {
    event.preventDefault();
    setBusy(true);
    setNotice('');
    setInfoMessage('');
    try {
      const data = await api('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password })
      });
      sessionStorage.setItem('edusmart_token', data.token);
      onLogin(data.user);
    } catch (error) {
      setNotice(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitForgot(event) {
    event.preventDefault();
    setBusy(true);
    setNotice('');
    setInfoMessage('');
    try {
      const data = await api('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email })
      });
      setInfoMessage(data.message);
      setMode('reset');
    } catch (error) {
      setNotice(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitReset(event) {
    event.preventDefault();
    if (newPassword !== confirmPassword) {
      setNotice('Mật khẩu xác nhận không khớp.');
      return;
    }
    setBusy(true);
    setNotice('');
    try {
      const data = await api('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token: resetToken, password: newPassword })
      });
      setPassword(newPassword);
      setInfoMessage(data.message);
      setMode('login');
    } catch (error) {
      setNotice(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-layout">
      <div className="auth-visual">
        <div className="brand brand-light">
          <div className="brand-mark">
            <GraduationCap size={21} />
          </div>
          <span>
            edusmart<span className="brand-dot">.</span>
          </span>
        </div>
        <div className="visual-copy">
          <div className="eyebrow light">
            <Sparkles size={14} /> HỆ THỐNG ÔN TẬP TRẮC NGHIỆM TÍCH HỢP AI AGENT & RAG
          </div>
          <h1>
            Quản lý học phần,
            <br />
            <em>kho tri thức RAG</em> & ngân hàng đề.
          </h1>
          <p>
            Không gian dành cho giảng viên quản lý câu hỏi trắc nghiệm, biên soạn nội dung ôn tập, tải tài liệu học phần
            lập chỉ mục Vector DB, duyệt câu hỏi do AI sinh và phân tích kết quả học tập của sinh viên.
          </p>
          <div className="visual-points">
            <span>
              <Check size={15} /> Quản lý ngân hàng câu hỏi & duyệt câu hỏi nháp do AI sinh
            </span>
            <span>
              <Check size={15} /> Tải tài liệu PDF/DOCX/PPTX & theo dõi trạng thái lập chỉ mục RAG
            </span>
            <span>
              <Check size={15} /> Thống kê chủ đề sinh viên hay làm sai & truy vấn AI phổ biến
            </span>
          </div>
        </div>
        <div className="visual-bottom">Đề tài Nhóm 02 · Không gian Giảng viên · 2026</div>
      </div>

      <div className="auth-form-side">
        <div className="auth-card">
          {mode === 'login' && (
            <>
              <div className="auth-heading">
                <div className="eyebrow">DÀNH CHO GIẢNG VIÊN</div>
                <h2>Đăng nhập</h2>
                <p>Đăng nhập bằng tài khoản giảng viên để quản lý học phần và ngân hàng câu hỏi.</p>
              </div>
              {notice && <div className="inline-error">{notice}</div>}
              {infoMessage && <div className="inline-success">{infoMessage}</div>}
              <form onSubmit={submitLogin} className="form-stack">
                <label>
                  Email giảng viên
                  <input
                    name="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="giangvien@truong.edu.vn"
                    required
                    autoComplete="email"
                  />
                </label>
                <label>
                  Mật khẩu
                  <input
                    name="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mật khẩu"
                    required
                    minLength="8"
                    autoComplete="current-password"
                  />
                </label>
                <div className="auth-row-between">
                  <button
                    type="button"
                    className="link-button"
                    onClick={() => {
                      setNotice('');
                      setInfoMessage('');
                      setMode('forgot');
                    }}
                  >
                    Quên mật khẩu?
                  </button>
                </div>
                <button className="primary-button full-button" disabled={busy}>
                  {busy ? 'Đang xử lý...' : 'Đăng nhập'} <ArrowRight size={16} />
                </button>
              </form>
            </>
          )}

          {mode === 'forgot' && (
            <>
              <div className="auth-heading">
                <div className="eyebrow">KHÔI PHỤC TÀI KHOẢN</div>
                <h2>Quên mật khẩu</h2>
                <p>Nhập email giảng viên đã đăng ký để nhận liên kết / mã đặt lại mật khẩu.</p>
              </div>
              {notice && <div className="inline-error">{notice}</div>}
              <form onSubmit={submitForgot} className="form-stack">
                <label>
                  Email đã đăng ký
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="giangvien@truong.edu.vn"
                    required
                  />
                </label>
                <button className="primary-button full-button" disabled={busy}>
                  <Mail size={15} /> {busy ? 'Đang gửi yêu cầu...' : 'Gửi yêu cầu đặt lại mật khẩu'}
                </button>
                <button
                  type="button"
                  className="secondary-button full-button"
                  onClick={() => {
                    setNotice('');
                    setMode('login');
                  }}
                >
                  ← Quay lại đăng nhập
                </button>
              </form>
            </>
          )}

          {mode === 'reset' && (
            <>
              <div className="auth-heading">
                <div className="eyebrow">ĐẶT LẠI MẬT KHẨU</div>
                <h2>Tạo mật khẩu mới</h2>
                <p>Nhập mã xác nhận khôi phục và mật khẩu mới cho tài khoản {email}.</p>
              </div>
              {notice && <div className="inline-error">{notice}</div>}
              {infoMessage && <div className="inline-success">{infoMessage}</div>}
              <form onSubmit={submitReset} className="form-stack">
                <label>
                  Mã xác nhận đặt lại mật khẩu
                  <input
                    required
                    value={resetToken}
                    onChange={(e) => setResetToken(e.target.value)}
                    placeholder="Ví dụ: A1B2C3D4"
                  />
                </label>
                <label>
                  Mật khẩu mới (tối thiểu 8 ký tự)
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Nhập mật khẩu mới"
                  />
                </label>
                <label>
                  Xác nhận mật khẩu mới
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Nhập lại mật khẩu mới"
                  />
                </label>
                <button className="primary-button full-button" disabled={busy}>
                  <KeyRound size={15} /> {busy ? 'Đang cập nhật...' : 'Cập nhật mật khẩu mới'}
                </button>
                <button
                  type="button"
                  className="secondary-button full-button"
                  onClick={() => {
                    setNotice('');
                    setMode('login');
                  }}
                >
                  ← Quay lại đăng nhập
                </button>
              </form>
            </>
          )}

          <div className="auth-note">
            <ShieldCheck size={14} /> Tài khoản giảng viên được phân quyền theo lớp và môn học phụ trách.
          </div>
        </div>
      </div>
    </div>
  );
}

function Stat({ icon: Icon, label, value, sub, tone, onClick }) {
  return (
    <div className={`stat-card ${onClick ? 'clickable' : ''}`} onClick={onClick}>
      <div className={`stat-icon ${tone}`}>
        <Icon size={18} />
      </div>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      <div className="stat-sub">{sub}</div>
    </div>
  );
}

function ManagementDashboard({ user, onNavigate }) {
  const [data, setData] = useState(null);
  useEffect(() => {
    api('/manage/overview')
      .then((res) => setData(res))
      .catch(() => setData(null));
  }, []);
  const stats = data?.stats || {};
  const recentResults = data?.recentResults || [];
  const topicErrors = data?.topicErrors || [];

  return (
    <>
      <div className="welcome-row">
        <div>
          <div className="eyebrow">GIẢNG VIÊN · KHÔNG GIAN GIẢNG DẠY</div>
          <h1>Chào {user.fullname || 'Giảng viên'}</h1>
          <p>
            Quản lý ngân hàng câu hỏi, nội dung ôn tập, kho tài liệu RAG và theo dõi kết quả học tập của sinh viên.
          </p>
        </div>
        <div className="welcome-actions">
          <button className="secondary-button" onClick={() => onNavigate('documents')}>
            <BookOpen size={16} /> Tải tài liệu RAG
          </button>
          <button className="primary-button" onClick={() => onNavigate('manage')}>
            <FileQuestion size={16} /> Ngân hàng câu hỏi
          </button>
        </div>
      </div>

      <div className="stats-grid">
        <Stat
          icon={GraduationCap}
          label="Môn & Lớp phụ trách"
          value={stats.subjects != null ? `${stats.subjects} môn · ${stats.classes || 0} lớp` : '—'}
          sub={`${stats.students ?? 0} sinh viên theo học`}
          tone="blue"
          onClick={() => onNavigate('profile')}
        />
        <Stat
          icon={FileQuestion}
          label="Ngân hàng câu hỏi"
          value={stats.questions ?? '—'}
          sub={`${stats.pending_drafts ?? 0} câu hỏi nháp AI chờ duyệt`}
          tone="violet"
          onClick={() => onNavigate('manage')}
        />
        <Stat
          icon={BookOpenText}
          label="Nội dung & Tài liệu RAG"
          value={stats.contents != null ? `${stats.contents} bài · ${stats.documents || 0} tệp` : '—'}
          sub="Học liệu ôn tập & tài liệu đã tải lên"
          tone="mint"
          onClick={() => onNavigate('learning-content')}
        />
        <Stat
          icon={Activity}
          label="Kết quả & Truy vấn AI"
          value={stats.attempts != null ? `${stats.attempts} lượt làm bài` : '—'}
          sub={`Điểm TB: ${stats.average_score ?? 0}% · ${stats.ai_conversations ?? 0} lượt hỏi AI`}
          tone="orange"
          onClick={() => onNavigate('results')}
        />
      </div>

      <div className="bottom-grid">
        <div className="panel management-panel">
          <div className="section-head small">
            <div>
              <h3>Công cụ giảng dạy & Quản lý học phần</h3>
              <p>Đầy đủ các chức năng dành cho giảng viên theo đặc tả đề tài</p>
            </div>
          </div>
          <div className="management-links">
            <button onClick={() => onNavigate('manage')}>
              <FileQuestion />
              <span>
                <b>Quản lý câu hỏi & Duyệt câu hỏi AI</b>
                <small>Thêm, sửa, xóa câu hỏi trắc nghiệm và duyệt bản nháp do AI sinh</small>
              </span>
              <ArrowRight />
            </button>
            <button onClick={() => onNavigate('learning-content')}>
              <BookOpenText />
              <span>
                <b>Quản lý nội dung ôn tập</b>
                <small>Biên soạn nội dung theo môn học, chủ đề và gắn bộ câu hỏi ôn tập</small>
              </span>
              <ArrowRight />
            </button>
            <button onClick={() => onNavigate('documents')}>
              <BookOpen />
              <span>
                <b>Tài liệu học phần & Lập chỉ mục RAG</b>
                <small>Tải lên PDF/DOCX/PPTX, quản lý chỉ mục vector và sinh câu hỏi bằng AI</small>
              </span>
              <ArrowRight />
            </button>
            <button onClick={() => onNavigate('results')}>
              <ClipboardList />
              <span>
                <b>Xem kết quả ôn tập của sinh viên</b>
                <small>Tra cứu điểm số, số câu đúng/sai và chi tiết bài làm theo lớp, sinh viên</small>
              </span>
              <ArrowRight />
            </button>
            <button onClick={() => onNavigate('analytics')}>
              <ChartNoAxesCombined />
              <span>
                <b>Thống kê học tập & Truy vấn AI</b>
                <small>Báo cáo chủ đề sinh viên hay làm sai và nội dung sinh viên hay hỏi AI</small>
              </span>
              <ArrowRight />
            </button>
          </div>
        </div>

        <div className="panel dashboard-side-panel">
          <div className="section-head small">
            <div>
              <h3>Hoạt động sinh viên gần đây</h3>
              <p>Kết quả ôn tập & chủ đề cần lưu ý</p>
            </div>
            <button className="link-button" onClick={() => onNavigate('results')}>
              Xem tất cả →
            </button>
          </div>

          {recentResults.length ? (
            <div className="recent-list">
              {recentResults.map((item) => (
                <div className="recent-item" key={item.id} onClick={() => onNavigate('results')}>
                  <div className="recent-book">
                    <Users size={16} />
                  </div>
                  <div className="recent-info">
                    <b>
                      {item.student_name} <small>({item.class_name})</small>
                    </b>
                    <span>
                      {item.subject_name} · {item.correct_count}/{item.total_count} câu đúng
                    </span>
                  </div>
                  <span className={`score-badge ${Number(item.score) >= 50 ? 'good' : 'low'}`}>
                    {Number(item.score).toFixed(0)}%
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-inline">Chưa có lượt làm bài của sinh viên.</div>
          )}

          {topicErrors.length > 0 && (
            <div className="dashboard-weak-topics">
              <div className="weak-head">
                <Bot size={15} />
                <b>Chủ đề sinh viên hay làm sai</b>
              </div>
              {topicErrors.map((t, idx) => (
                <div className="weak-row" key={idx}>
                  <div>
                    <b>{t.topic_name}</b>
                    <small>{t.subject_name}</small>
                  </div>
                  <span className="weak-rate">{t.error_rate}% sai</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function pageTitle(page) {
  return (
    {
      home: 'Tổng quan',
      manage: 'Ngân hàng câu hỏi & Duyệt AI',
      documents: 'Tài liệu học phần (RAG)',
      'learning-content': 'Nội dung ôn tập',
      results: 'Kết quả sinh viên',
      analytics: 'Thống kê học tập & Truy vấn AI',
      profile: 'Hồ sơ giảng viên'
    }[page] || 'Tổng quan'
  );
}

function initials(name = '') {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(-2)
      .map((x) => x[0]?.toUpperCase())
      .join('') || 'GV'
  );
}
