import { useEffect, useState } from 'react';
import { useToast } from '../../context/ToastContext.jsx';
import { useModals } from '../../context/ModalContext.jsx';
import { adminApi } from '../../api/client.js';
import Badge from '../../components/ui/Badge.jsx';
import Button from '../../components/ui/Button.jsx';
import Icon from '../../components/ui/Icon.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';

// Nhãn hiển thị trong ô chọn giảng viên (id đứng trước để tách ra khi gửi lên API)
const teacherLabel = (t) => `${t.id} — ${t.hoTen}${t.vaiTro === 'QUAN_TRI' ? ' (Quản trị viên)' : ''}`;

export default function AClasses() {
  const { showToast } = useToast();
  const { openForm } = useModals();
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [assignments, setAssignments] = useState({});
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const [c, s, t] = await Promise.all([adminApi.classes(), adminApi.subjects(), adminApi.assignableTeachers()]);
      const classItems = c.items ?? [];
      setClasses(classItems); setSubjects(s.items ?? []); setTeachers(t.items ?? []);
      const lists = await Promise.all(classItems.map((x) => adminApi.classSubjects(x.id).catch(() => [])));
      setAssignments(Object.fromEntries(classItems.map((x, i) => [x.id, Array.isArray(lists[i]) ? lists[i] : (lists[i]?.items ?? [])])));
    } catch (e) { showToast(e.message, 'error'); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const classForm = (item) => openForm({
    key: `class-${item?.id ?? 'new'}`,
    title: item ? 'Sửa lớp học' : 'Thêm lớp học',
    fields: [
      { name: 'ma', label: 'Mã lớp', type: 'text', half: true },
      { name: 'ten', label: 'Tên lớp', type: 'text', half: true },
      { name: 'namHoc', label: 'Năm học', type: 'text', half: true },
      { name: 'trangThai', label: 'Trạng thái', type: 'select', half: true, options: ['HOAT_DONG', 'LUU_TRU'] },
    ],
    initialValues: item ?? { ma: '', ten: '', namHoc: '2026-2027', trangThai: 'HOAT_DONG' },
    onSubmit: async (v) => { try { item ? await adminApi.updateClass(item.id, v) : await adminApi.createClass(v); await load(); showToast('Đã lưu lớp học', 'success'); } catch (e) { showToast(e.message, 'error'); return false; } },
  });

  const subjectForm = (item) => openForm({
    key: `subject-${item?.id ?? 'new'}`,
    title: item ? 'Sửa môn học' : 'Thêm môn học',
    fields: [
      { name: 'ma', label: 'Mã môn', type: 'text', half: true },
      { name: 'ten', label: 'Tên môn', type: 'text', half: true },
      { name: 'moTa', label: 'Mô tả', type: 'textarea' },
      { name: 'trangThai', label: 'Trạng thái', type: 'select', half: true, options: ['HOAT_DONG', 'AN'] },
    ],
    initialValues: item ?? { ma: '', ten: '', moTa: '', trangThai: 'HOAT_DONG' },
    onSubmit: async (v) => { try { item ? await adminApi.updateSubject(item.id, v) : await adminApi.createSubject(v); await load(); showToast('Đã lưu môn học', 'success'); } catch (e) { showToast(e.message, 'error'); return false; } },
  });

  const assign = async (cls) => openForm({
    key: `assign-${cls.id}-${Date.now()}`,
    title: `Gán môn học & giảng viên — ${cls.ten}`,
    fields: [
      { name: 'monHocId', label: 'Môn học', type: 'select', options: subjects.map((s) => `${s.id} — ${s.ma} — ${s.ten}`) },
      { name: 'giangVienId', label: 'Giảng viên', type: 'select', options: teachers.map(teacherLabel) },
      { name: 'hocKy', label: 'Học kỳ', type: 'text' },
    ],
    initialValues: { monHocId: subjects[0] ? `${subjects[0].id} — ${subjects[0].ma} — ${subjects[0].ten}` : '', giangVienId: teachers[0] ? teacherLabel(teachers[0]) : '', hocKy: '2026.1' },
    onSubmit: async (v) => { try { await adminApi.createClassSubject(cls.id, { monHocId: Number(v.monHocId.split(' — ')[0]), giangVienId: Number(v.giangVienId.split(' — ')[0]), hocKy: v.hocKy }); showToast('Đã gán môn và giảng viên', 'success'); await load(); } catch (e) { showToast(e.message, 'error'); return false; } },
  });

  const changeTeacher = (cls, a) => {
    const current = teachers.find((t) => t.id === a.giangVien?.id);
    openForm({
      key: `reassign-${a.id}-${Date.now()}`,
      title: `Đổi giảng viên — ${a.monHoc.ten} (${cls.ten})`,
      fields: [
        { name: 'giangVienId', label: 'Giảng viên', type: 'select', options: teachers.map(teacherLabel) },
        { name: 'hocKy', label: 'Học kỳ', type: 'text' },
      ],
      initialValues: { giangVienId: current ? teacherLabel(current) : (teachers[0] ? teacherLabel(teachers[0]) : ''), hocKy: a.hocKy ?? '' },
      onSubmit: async (v) => {
        try {
          await adminApi.updateClassSubject(a.id, { giangVienId: Number(v.giangVienId.split(' — ')[0]), hocKy: v.hocKy?.trim() || null });
          showToast('Đã cập nhật giảng viên phụ trách', 'success'); await load();
        } catch (e) { showToast(e.message, 'error'); return false; }
      },
    });
  };

  const removeAssignment = async (a) => {
    if (!window.confirm(`Gỡ môn ${a.monHoc.ten} khỏi lớp ${a.lop.ten}?`)) return;
    try { await adminApi.deleteClassSubject(a.id); showToast('Đã gỡ môn khỏi lớp', 'success'); await load(); }
    catch (e) { showToast(e.message, 'error'); }
  };

  const removeClass = async (c) => { try { await adminApi.deleteClass(c.id); await load(); showToast('Đã xóa lớp', 'success'); } catch (e) { showToast(e.message, 'error'); } };
  const removeSubject = async (s) => { try { await adminApi.deleteSubject(s.id); await load(); showToast('Đã xóa môn', 'success'); } catch (e) { showToast(e.message, 'error'); } };

  if (loading) return <div className="text-sm text-slate-500">Đang tải lớp và môn học...</div>;
  return <>
    <PageHeader title="Quản Lý Lớp Học & Môn Học" />
    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
      <div className="card p-5 space-y-4">
        <div className="flex items-center justify-between"><h3 className="text-sm font-bold">Danh sách lớp</h3><Button onClick={() => classForm()} className="text-[11px] py-1.5 px-3"><Icon name="plus" className="w-3 h-3"/>Thêm</Button></div>
        {classes.map((c) => <div key={c.id} className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs"><div className="flex justify-between gap-3"><div><div className="font-bold">{c.ten}</div><div className="text-slate-400">{c.ma} · {c.soSinhVien ?? 0} sinh viên · {c.soMon ?? 0} môn</div></div><Badge tone={c.trangThai === 'HOAT_DONG' ? 'emerald' : 'slate'}>{c.trangThai}</Badge></div><div className="flex gap-3 mt-2"><button onClick={() => classForm(c)} className="text-indigo-600 font-bold">Sửa</button><button onClick={() => assign(c)} className="text-emerald-600 font-bold">Gán môn/GV</button><button onClick={() => removeClass(c)} className="text-rose-600 font-bold">Xóa</button></div>
        {(assignments[c.id] ?? []).length > 0 && <div className="mt-3 pt-2 border-t border-slate-200 space-y-1.5">
          {assignments[c.id].map((a) => <div key={a.id} className="flex items-center justify-between gap-2">
            <div><span className="font-bold">{a.monHoc.ma}</span> — {a.giangVien?.hoTen}{a.hocKy ? <span className="text-slate-400"> · {a.hocKy}</span> : null}</div>
            <div className="flex gap-2 shrink-0"><button onClick={() => changeTeacher(c, a)} className="text-indigo-600 font-bold">Đổi GV</button><button onClick={() => removeAssignment(a)} className="text-rose-600 font-bold">Gỡ</button></div>
          </div>)}
        </div>}
        </div>)}
      </div>
      <div className="card p-5 space-y-4">
        <div className="flex items-center justify-between"><h3 className="text-sm font-bold">Danh sách môn học</h3><Button onClick={() => subjectForm()} className="text-[11px] py-1.5 px-3"><Icon name="plus" className="w-3 h-3"/>Thêm</Button></div>
        {subjects.map((s) => <div key={s.id} className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs flex items-center justify-between gap-3"><div><div className="flex items-center gap-2"><Badge tone="indigo">{s.ma}</Badge><span className="font-bold">{s.ten}</span></div><div className="text-slate-400 mt-1">{s.soLop ?? 0} lớp đang học</div></div><div className="flex gap-2"><button onClick={() => subjectForm(s)} className="text-indigo-600 font-bold">Sửa</button><button onClick={() => removeSubject(s)} className="text-rose-600 font-bold">Xóa</button></div></div>)}
      </div>
    </div>
  </>;
}
