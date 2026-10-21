import { useEffect, useState } from 'react';
import {
  BadgeCheck,
  BookOpen,
  KeyRound,
  Phone,
  Save,
  ShieldCheck,
  UserRound,
  Users
} from 'lucide-react';
import { api } from '../services/api.js';
import '../styles/teacher-pages.css';

export default function ProfilePage({ user, onUpdated }) {
  const [fullname, setFullname] = useState(user.fullname || '');
  const [email, setEmail] = useState(user.email || '');
  const [phone, setPhone] = useState(user.phone || '');
  const [code, setCode] = useState(user.code || '');
  const [assignments, setAssignments] = useState(user.assignments || []);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pwdBusy, setPwdBusy] = useState(false);

  useEffect(() => {
    api('/auth/me')
      .then(({ user: freshProfile }) => {
        setFullname(freshProfile.fullname || '');
        setEmail(freshProfile.email || '');
        setPhone(freshProfile.phone || '');
        setCode(freshProfile.code || '');
        setAssignments(freshProfile.assignments || []);
        onUpdated(freshProfile);
      })
      .catch(() => {});
  }, []);

  async function saveProfile(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const { user: updated } = await api('/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({ fullname, email, phone, code })
      });
      onUpdated(updated);
      setAssignments(updated.assignments || assignments);
      setNotice('Thông tin hồ sơ cá nhân đã được cập nhật thành công.');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitPassword(event) {
    event.preventDefault();
    if (newPassword !== confirmPassword) {
      setError('Mật khẩu mới và xác nhận mật khẩu không khớp.');
      return;
    }
    setPwdBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await api('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword })
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setNotice(res.message || 'Đã đổi mật khẩu thành công.');
    } catch (e) {
      setError(e.message);
    } finally {
      setPwdBusy(false);
    }
  }

  return (
    <section className="teacher-page">
      <header className="teacher-heading">
        <div>
          <span className="teacher-kicker">TÀI KHOẢN CÁ NHÂN & PHÂN CÔNG GIẢNG DẠY</span>
          <h1>Hồ sơ giảng viên</h1>
          <p>Xem thông tin tài khoản, cập nhật hồ sơ cá nhân, đổi mật khẩu và kiểm tra danh sách lớp/môn phụ trách.</p>
        </div>
      </header>

      {error && <div className="teacher-error">{error}</div>}
      {notice && <div className="teacher-success">{notice}</div>}

      <div className="profile-layout">
        <aside className="profile-card">
          <div className="profile-avatar">
            <UserRound size={26} />
          </div>
          <h2>{fullname || 'Giảng viên'}</h2>
          <span>{email}</span>
          <div className="profile-role">
            <BadgeCheck size={14} /> Giảng viên {code ? `· Mã ${code}` : ''}
          </div>
          {phone && (
            <div className="profile-meta-line">
              <Phone size={13} /> {phone}
            </div>
          )}
          <div className="profile-note">
            <ShieldCheck size={15} /> Tài khoản và quyền truy xuất dữ liệu học tập được giới hạn theo các lớp và học
            phần được phân công.
          </div>

          <div className="profile-assignments">
            <b>
              <BookOpen size={14} /> Học phần & Lớp phụ trách ({assignments.length})
            </b>
            {assignments.length ? (
              <div className="assignment-list">
                {assignments.map((a) => (
                  <div className="assignment-item" key={a.id}>
                    <div>
                      <strong>
                        {a.subject_code} · {a.subject_name}
                      </strong>
                      <small>
                        Lớp {a.class_code} ({a.class_name}) · {a.semester || 'HK1'}
                      </small>
                    </div>
                    <span className="student-pill">
                      <Users size={11} /> {a.student_count} SV
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="detail-q-empty">Chưa có lớp học nào được phân công.</p>
            )}
          </div>
        </aside>

        <div className="profile-forms-stack">
          <form className="profile-form" onSubmit={saveProfile}>
            <div className="profile-form-head">
              <h2>Cập nhật thông tin cá nhân</h2>
              <p>Chỉnh sửa họ tên, mã giảng viên, email và số điện thoại liên hệ.</p>
            </div>
            <div className="teacher-form-grid">
              <label>
                Họ và tên giảng viên
                <input
                  required
                  minLength={2}
                  maxLength={100}
                  value={fullname}
                  onChange={(e) => setFullname(e.target.value)}
                />
              </label>
              <label>
                Mã giảng viên
                <input
                  maxLength={20}
                  placeholder="Ví dụ: GV001"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                />
              </label>
              <label>
                Email liên hệ
                <input
                  required
                  type="email"
                  maxLength={150}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              <label>
                Số điện thoại
                <input
                  maxLength={20}
                  placeholder="Ví dụ: 0901234567"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </label>
            </div>
            <div className="teacher-form-actions">
              <button className="teacher-primary" disabled={busy}>
                <Save size={15} />
                {busy ? 'Đang lưu...' : 'Lưu thông tin hồ sơ'}
              </button>
            </div>
          </form>

          <form className="profile-form" onSubmit={submitPassword}>
            <div className="profile-form-head">
              <h2>Đổi mật khẩu đăng nhập</h2>
              <p>Cập nhật mật khẩu mới để bảo vệ tài khoản giảng viên của bạn.</p>
            </div>
            <div className="teacher-form-grid">
              <label className="teacher-span-2">
                Mật khẩu hiện tại
                <input
                  required
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Nhập mật khẩu đang sử dụng"
                />
              </label>
              <label>
                Mật khẩu mới (ít nhất 8 ký tự)
                <input
                  required
                  type="password"
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Nhập mật khẩu mới"
                />
              </label>
              <label>
                Xác nhận mật khẩu mới
                <input
                  required
                  type="password"
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Nhập lại mật khẩu mới"
                />
              </label>
            </div>
            <div className="teacher-form-actions">
              <button className="teacher-primary" disabled={pwdBusy}>
                <KeyRound size={15} />
                {pwdBusy ? 'Đang cập nhật...' : 'Đổi mật khẩu'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}
