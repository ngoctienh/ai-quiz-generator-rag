import { useData } from '../../context/DataContext.jsx';
import { useModals } from '../../context/ModalContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Button from '../../components/ui/Button.jsx';
import DataTable from '../../components/ui/DataTable.jsx';
import Icon from '../../components/ui/Icon.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';

const ADD_FIELDS = [
  { name: 'id', label: 'Mã GV', placeholder: 'VD: GV88120' },
  { name: 'name', label: 'Họ và tên' },
  { name: 'email', label: 'Email', type: 'email' },
  { name: 'password', label: 'Mật khẩu (tùy chọn)', type: 'password' },
];
const EDIT_FIELDS = [
  { name: 'name', label: 'Họ và tên' },
  { name: 'email', label: 'Email', type: 'email' },
  { name: 'password', label: 'Mật khẩu mới (để trống nếu không đổi)', type: 'password', placeholder: 'Tối thiểu 8 ký tự' },
];

export default function ATeachers() {
  const { teachers, addTeacher, updateTeacher, deleteTeacher, loadingUsers } = useData();
  const { openForm } = useModals();
  const { showToast } = useToast();

  const openAdd = () => openForm({
    title: 'Thêm Giảng Viên Mới', fields: ADD_FIELDS,
    onSubmit: async (v) => {
      if (!v.id?.trim() || !v.name?.trim() || !v.email?.trim()) { showToast('Điền đầy đủ thông tin!', 'error'); return false; }
      try { await addTeacher({ id:v.id.trim(), name:v.name.trim(), email:v.email.trim(), password:v.password }); showToast('Đã thêm giảng viên!', 'success'); }
      catch(e){ showToast(e.message,'error'); return false; }
    }
  });

  const edit = (t) => openForm({
    title:`Chỉnh Sửa ${t.id}`, fields:EDIT_FIELDS, initialValues:{name:t.name,email:t.email,password:''},
    onSubmit:async(v)=>{
      const pw = v.password?.trim();
      if (pw && pw.length < 8) { showToast('Mật khẩu mới tối thiểu 8 ký tự!', 'error'); return false; }
      try{await updateTeacher(t.id,{name:v.name,email:v.email,password:pw});showToast(pw ? 'Đã cập nhật giảng viên và đổi mật khẩu!' : 'Cập nhật giảng viên!','success')}catch(e){showToast(e.message,'error');return false;}
    }
  });

  const remove = async (t) => {
    if (!window.confirm(`Xóa giảng viên ${t.id}?`)) return;
    try { await deleteTeacher(t.id); showToast('Đã xóa giảng viên','success'); } catch(e){showToast(e.message,'error');}
  };

  return <>
    <PageHeader title="Quản Lý Giảng Viên" action={<Button variant="success" onClick={openAdd} className="text-xs"><Icon name="plus" className="w-3.5 h-3.5"/>Thêm giảng viên</Button>} />
    {loadingUsers ? <div className="text-sm text-slate-400">Đang tải dữ liệu...</div> :
    <DataTable headers={['Mã GV','Họ và tên','Email','Bộ môn',{label:'Thao tác',className:'text-right'}]}>
      {teachers.map((t)=><tr key={t.dbId}><td><Badge tone="emerald">{t.id}</Badge></td><td className="font-bold">{t.name}</td><td className="text-slate-500 text-xs">{t.email}</td><td><Badge tone="slate">{t.dept}</Badge></td><td className="text-right"><div className="flex justify-end gap-2"><button onClick={()=>edit(t)} className="text-xs font-bold text-indigo-600">Sửa</button><button onClick={()=>remove(t)} className="text-xs font-bold text-rose-600">Xóa</button></div></td></tr>)}
    </DataTable>}
  </>;
}
