import { useEffect, useState } from 'react';
import Badge from '../../components/ui/Badge.jsx';
import Button from '../../components/ui/Button.jsx';
import DataTable from '../../components/ui/DataTable.jsx';
import Icon from '../../components/ui/Icon.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import StatCard from '../../components/ui/StatCard.jsx';
import { adminApi } from '../../api/client.js';

const TOOL_NAMES = {
  TRA_CUU_TAI_LIEU: 'Tra cứu giáo trình (Gemini File Search)',
  TRA_CUU_KET_QUA_HOC_TAP: 'Phân tích kết quả học tập sinh viên',
  SINH_CAU_HOI: 'Sinh câu hỏi trắc nghiệm từ học liệu',
  GIAI_THICH_DAP_AN: 'Giải thích câu hỏi & đáp án',
  LAP_KE_HOACH: 'Lập kế hoạch ôn tập cá nhân hóa',
};

export default function AMonitor() {
  const [summary, setSummary] = useState(null);
  const [runs, setRuns] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [s, r] = await Promise.all([
        adminApi.monitorSummary(24),
        adminApi.monitorRuns({ size: 50 }),
      ]);
      setSummary(s);
      setRuns(r.items ?? []);
      setError('');
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (error) return <div className="card p-5 text-sm text-rose-600">{error}</div>;
  if (!summary) return <div className="text-sm text-slate-500">Đang tải giám sát AI...</div>;

  const metrics = [
    ['Thời gian phản hồi TB', summary.tbMsTong == null ? '—' : `${summary.tbMsTong} ms`, 'timer', 'indigo'],
    ['Tỷ lệ thành công (24h)', summary.tyLeThanhCong == null ? '—' : `${summary.tyLeThanhCong}%`, 'check-circle-2', 'emerald'],
    ['Yêu cầu hôm nay', summary.homNay ?? 0, 'zap', 'amber'],
    ['Tỷ lệ lỗi (24h)', summary.tyLeLoi == null ? '0%' : `${summary.tyLeLoi}%`, 'alert-triangle', 'rose'],
  ];

  return (
    <>
      <PageHeader
        title="Giám Sát Hoạt Động AI Agent & RAG"
        action={
          <Button variant="secondary" onClick={load} disabled={loading} className="text-xs">
            <Icon name="refresh-cw" className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Làm mới số liệu
          </Button>
        }
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {metrics.map(([label, value, icon, tone]) => (
          <StatCard key={label} label={label} value={value} icon={icon} tone={tone} size="md" gap="gap-3" colorValue />
        ))}
      </div>

      {summary.congCu?.length > 0 && (
        <div className="card p-5">
          <h3 className="text-sm font-bold mb-3">Thống kê gọi công cụ của AI Agent (24 giờ qua)</h3>
          <DataTable bare headers={['Công cụ Agent', 'Số lượt gọi', 'Số lỗi', 'Thời gian xử lý TB']}>
            {summary.congCu.map((t) => (
              <tr key={t.tenCongCu}>
                <td className="font-medium text-slate-800">{TOOL_NAMES[t.tenCongCu] || t.tenCongCu}</td>
                <td>
                  <Badge tone="indigo">{t.soLan} lượt</Badge>
                </td>
                <td>
                  <Badge tone={t.soLoi > 0 ? 'rose' : 'emerald'}>{t.soLoi}</Badge>
                </td>
                <td className="font-mono text-xs">{t.tbMs == null ? '—' : `${t.tbMs} ms`}</td>
              </tr>
            ))}
          </DataTable>
        </div>
      )}

      <div className="card p-5">
        <h3 className="text-sm font-bold mb-4">Nhật ký điều phối AI Agent gần đây</h3>
        {!runs.length ? (
          <p className="text-xs text-slate-400">Chưa có lượt chạy Agent nào được ghi nhận.</p>
        ) : (
          <div className="space-y-2">
            {runs.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center gap-3 text-xs text-slate-600 py-2.5 border-b border-slate-100 last:border-0"
              >
                <span className="font-mono text-slate-400">
                  {new Date(r.ngayTao).toLocaleString('vi-VN', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                    day: '2-digit',
                    month: '2-digit',
                  })}
                </span>
                <Badge tone="indigo">{r.yDinhNhan ?? r.yDinh}</Badge>
                <span className="font-semibold text-slate-800">
                  {r.nguoiDung?.hoTen || r.nguoiDung?.maNguoiDung || `#${r.nguoiDung?.id}`}
                </span>
                {r.monHoc && <span className="text-slate-500">• {r.monHoc.ten}</span>}
                {r.tongSoBuoc > 0 && (
                  <Badge tone="slate">{r.tongSoBuoc} bước công cụ</Badge>
                )}
                <span className="ml-auto font-mono">
                  {r.msTong == null ? '—' : `${r.msTong} ms`}
                </span>
                <div
                  title={r.trangThai}
                  className={`w-2.5 h-2.5 rounded-full ${
                    r.trangThai === 'THANH_CONG'
                      ? 'bg-emerald-500'
                      : r.trangThai === 'LOI'
                        ? 'bg-rose-500'
                        : 'bg-amber-500'
                  }`}
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
