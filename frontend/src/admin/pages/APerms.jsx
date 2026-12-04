import { useEffect, useState } from 'react';
import { useToast } from '../../context/ToastContext.jsx';
import { adminApi } from '../../api/client.js';
import Button from '../../components/ui/Button.jsx';
import DataTable from '../../components/ui/DataTable.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';

export default function APerms() {
  const { showToast } = useToast();
  const [matrix, setMatrix] = useState(null);
  const [draft, setDraft] = useState({ SINH_VIEN: [], GIANG_VIEN: [] });
  const load = async () => { try { const m = await adminApi.permissions(); setMatrix(m); setDraft({ SINH_VIEN: m.quyen.filter(q=>q.vaiTro.SINH_VIEN).map(q=>q.ma), GIANG_VIEN: m.quyen.filter(q=>q.vaiTro.GIANG_VIEN).map(q=>q.ma) }); } catch(e){showToast(e.message,'error');} };
  useEffect(()=>{load();},[]);
  if (!matrix) return <div className="text-sm text-slate-500">Đang tải phân quyền...</div>;
  const toggle = (role, perm, on) => setDraft((d)=>({...d,[role]:on?[...new Set([...d[role],perm])]:d[role].filter(x=>x!==perm)}));
  const save = async () => { try { await Promise.all(['SINH_VIEN','GIANG_VIEN'].map(r=>adminApi.setRolePermissions(r,draft[r]))); showToast('Đã lưu phân quyền','success'); await load(); } catch(e){showToast(e.message,'error');} };
  return <><PageHeader title="Phân Quyền Tài Khoản" action={<Button onClick={save} className="text-xs">Lưu thay đổi</Button>} /><DataTable headers={['Chức năng',{label:'Sinh viên',className:'text-center'},{label:'Giảng viên',className:'text-center'},{label:'Quản trị viên',className:'text-center'}]}>{matrix.quyen.map((p)=><tr key={p.ma}><td><div className="font-medium">{p.moTa}</div><div className="text-[10px] text-slate-400">{p.ma}</div></td>{['SINH_VIEN','GIANG_VIEN','QUAN_TRI'].map(r=><td key={r} className="text-center"><input type="checkbox" checked={r==='QUAN_TRI'||draft[r]?.includes(p.ma)} disabled={r==='QUAN_TRI'} onChange={e=>toggle(r,p.ma,e.target.checked)} className="w-4 h-4 accent-indigo-600"/></td>)}</tr>)}</DataTable></>;
}
