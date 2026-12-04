import { useEffect, useState } from 'react';
import PageHeader from '../../components/ui/PageHeader.jsx';
import StatCard from '../../components/ui/StatCard.jsx';
import Badge from '../../components/ui/Badge.jsx';
import { adminApi } from '../../api/client.js';

export default function ADashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { adminApi.dashboard().then(setData).catch((e) => setError(e.message)); }, []);
  if (error) return <div className="card p-5 text-sm text-rose-600">{error}</div>;
  if (!data) return <div className="text-sm text-slate-500">Đang tải tổng quan...</div>;
  return <>
    <PageHeader title="Tổng Quan Quản Trị" subtitle="Số liệu được lấy trực tiếp từ MySQL và AI Agent." />
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      <StatCard icon="graduation-cap" tone="indigo" label="Sinh viên" value={data.sinhVien} />
      <StatCard icon="user-cog" tone="emerald" label="Giảng viên" value={data.giangVien} />
      <StatCard icon="layers" tone="amber" label="Lớp học" value={data.lopHoc} />
      <StatCard icon="book-open" tone="purple" label="Môn học" value={data.monHoc} />
    </div>
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <StatCard icon="file-text" tone="indigo" label="Tài liệu đã lập chỉ mục" value={data.taiLieuDaLapChiMuc} />
      <StatCard icon="zap" tone="amber" label="Yêu cầu AI hôm nay" value={data.ai.yeuCauHomNay} />
      <StatCard icon="alert-triangle" tone="rose" label="Tỷ lệ lỗi AI" value={`${data.ai.tyLeLoi ?? 0}%`} />
    </div>
    <div className="card p-5 flex items-center justify-between">
      <div><div className="text-sm font-bold text-slate-900">Trạng thái hệ thống</div><div className="text-xs text-slate-500 mt-1">Theo dữ liệu AI Agent trong 24 giờ gần nhất.</div></div>
      <Badge tone={data.trangThaiHeThong === 'BINH_THUONG' ? 'emerald' : 'rose'}>{data.trangThaiHeThong === 'BINH_THUONG' ? 'Bình thường' : 'Suy giảm'}</Badge>
    </div>
  </>;
}
