import { useApp } from '../../context/AppContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import Button from '../../components/ui/Button.jsx';
import Icon from '../../components/ui/Icon.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';

export default function Profile() {
  const { user } = useApp();
  const { showToast } = useToast();

  return (
    <div className="max-w-xl mx-auto">
      <PageHeader title="Hồ Sơ Cá Nhân" subtitle="Xem và cập nhật thông tin tài khoản." />

      <div className="card p-6 mt-5 space-y-5">
        <div className="flex items-center gap-4 pb-5 border-b border-slate-100">
          <img src={user.avatar} alt={user.name} className="w-16 h-16 rounded-2xl object-cover ring-4 ring-indigo-100" />
          <div>
            <div className="text-base font-bold text-slate-900">{user.name}</div>
            <div className="text-xs text-slate-500 mt-0.5">{user.roleText}</div>
            <div className="text-xs text-indigo-600 mt-1">{user.email}</div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="font-semibold text-slate-700 block mb-1">Họ và tên</label>
            <input type="text" defaultValue={user.name} />
          </div>
          <div>
            <label className="font-semibold text-slate-700 block mb-1">Email</label>
            <input type="email" defaultValue={user.email} />
          </div>
          <div>
            <label className="font-semibold text-slate-700 block mb-1">Số điện thoại</label>
            <input type="text" defaultValue="0912 345 678" />
          </div>
          <div>
            <label className="font-semibold text-slate-700 block mb-1">Đơn vị công tác</label>
            <input type="text" defaultValue={user.roleText} />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <Button variant="secondary" onClick={() => showToast('Hủy thay đổi', 'info')} className="text-xs py-2">Hủy</Button>
          <Button onClick={() => showToast('Cập nhật hồ sơ thành công!', 'success')} className="text-xs py-2">
            <Icon name="save" className="w-3.5 h-3.5" />
            Lưu cập nhật
          </Button>
        </div>
      </div>
    </div>
  );
}
