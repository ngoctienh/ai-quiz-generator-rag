import { useData } from '../../context/DataContext.jsx';
import { useModals } from '../../context/ModalContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { adminApi } from '../../api/client.js';
import Badge from '../../components/ui/Badge.jsx';
import Button from '../../components/ui/Button.jsx';
import DataTable from '../../components/ui/DataTable.jsx';
import Icon from '../../components/ui/Icon.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';

const NO_CLASS = 'Chưa xếp lớp';
// id đứng trước để tách ra khi gửi lên API (cùng quy ước với trang Lớp học)
const classLabel = (c) => `${c.id} — ${c.ma} — ${c.ten}`;
const classIdOf = (label) => (label === NO_CLASS ? null : Number(label.split(' — ')[0]));

export default function AStudents() {
  const { students, addStudent, updateStudent, deleteStudent, loadingUsers } = useData();
  const { openForm } = useModals();
  const { showToast } = useToast();

  // Luôn lấy danh sách lớp mới nhất khi mở form (tránh dữ liệu cũ sau khi thêm/xóa lớp)
  const fetchClasses = async () => {
    try { return { ok: true, items: (await adminApi.classes()).items ?? [] }; }
    catch (e) { showToast(`Không tải được danh sách lớp: ${e.message}`, 'error'); return { ok: false, items: [] }; }
  };

  const openAdd = async () => {
    const { items } = await fetchClasses();
    openForm({
      title: 'Thêm Sinh Viên Mới',
      fields: [
        { name: 'id', label: 'Mã SV', placeholder: 'VD: SV210099' },
        { name: 'name', label: 'Họ và tên', placeholder: 'Nguyễn Văn A' },
        { name: 'email', label: 'Email', type: 'email', placeholder: 'a.nv@edu.vn' },
        { name: 'lop', label: 'Lớp (tùy chọn)', type: 'select', options: [NO_CLASS, ...items.map(classLabel)] },
        { name: 'password', label: 'Mật khẩu (tùy chọn)', type: 'password', placeholder: 'Để trống để tạo mật khẩu tạm' },
      ],
      onSubmit: async (v) => {
        if (!v.id?.trim() || !v.name?.trim() || !v.email?.trim()) { showToast('Điền đầy đủ thông tin!', 'error'); return false; }
        const pw = v.password?.trim();
        if (pw && pw.length < 8) { showToast('Mật khẩu tối thiểu 8 ký tự!', 'error'); return false; }
        const lopId = classIdOf(v.lop ?? NO_CLASS);
        try {
          await addStudent({ id: v.id.trim(), name: v.name.trim(), email: v.email.trim(), password: pw, lopIds: lopId ? [lopId] : undefined });
          showToast('Đã thêm sinh viên vào CSDL!', 'success');
        } catch (e) { showToast(e.message, 'error'); return false; }
      },
    });
  };

  const openEdit = async (s) => {
    const { ok, items } = await fetchClasses();
    const options = [NO_CLASS, ...items.map(classLabel)];
    const currentId = s.lopIds?.[0] ?? null;
    const current = items.find((c) => c.id === currentId);
    const initialLop = current ? classLabel(current) : NO_CLASS;
    openForm({
      title: `Chỉnh Sửa ${s.id}`,
      fields: [
        { name: 'name', label: 'Họ và tên' },
        { name: 'email', label: 'Email', type: 'email' },
        { name: 'lop', label: s.lopIds?.length > 1 ? `Lớp (đang học ${s.lopIds.length} lớp: ${s.cls})` : 'Lớp', type: 'select', options },
        { name: 'password', label: 'Mật khẩu mới (để trống nếu không đổi)', type: 'password', placeholder: 'Tối thiểu 8 ký tự' },
      ],
      initialValues: { name: s.name, email: s.email, lop: initialLop, password: '' },
      onSubmit: async (v) => {
        const pw = v.password?.trim();
        if (pw && pw.length < 8) { showToast('Mật khẩu mới tối thiểu 8 ký tự!', 'error'); return false; }
        const patch = { name: v.name, email: v.email, password: pw };
        // Chỉ đổi lớp khi người dùng thật sự chọn lớp khác (và đã tải được danh sách lớp),
        // tránh vô tình xóa/ghi đè lớp hiện tại.
        if (ok && v.lop !== initialLop) {
          const lopId = classIdOf(v.lop);
          patch.lopIds = lopId ? [lopId] : [];
        }
        try {
          await updateStudent(s.id, patch);
          showToast(pw ? 'Đã cập nhật sinh viên và đổi mật khẩu!' : 'Cập nhật sinh viên!', 'success');
        } catch (e) { showToast(e.message, 'error'); return false; }
      },
    });
  };

  const remove = async (s) => {
    if (!window.confirm(`Xóa sinh viên ${s.id}?`)) return;
    try { await deleteStudent(s.id); showToast('Đã xóa sinh viên', 'success'); }
    catch (e) { showToast(e.message, 'error'); }
  };

  return <>
    <PageHeader title="Quản Lý Sinh Viên" action={<Button onClick={openAdd} className="text-xs"><Icon name="plus" className="w-3.5 h-3.5" />Thêm sinh viên</Button>} />
    {loadingUsers ? <div className="text-sm text-slate-400">Đang tải dữ liệu...</div> :
    <DataTable headers={['Mã SV','Họ và tên','Email','Lớp',{label:'Thao tác',className:'text-right'}]}>
      {students.map((s) => <tr key={s.dbId}>
        <td><Badge tone="indigo">{s.id}</Badge></td><td className="font-bold">{s.name}</td>
        <td className="text-slate-500 text-xs">{s.email}</td><td><Badge tone="slate">{s.cls}</Badge></td>
        <td className="text-right"><div className="flex justify-end gap-2">
          <button onClick={() => openEdit(s)} className="text-xs font-bold text-indigo-600">Sửa</button>
          <button onClick={() => remove(s)} className="text-xs font-bold text-rose-600">Xóa</button>
        </div></td>
      </tr>)}
    </DataTable>}
  </>;
}
