import { useEffect, useState } from 'react';
import { useToast } from '../../context/ToastContext.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Button from '../../components/ui/Button.jsx';
import DataTable from '../../components/ui/DataTable.jsx';
import Icon from '../../components/ui/Icon.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import StatCard from '../../components/ui/StatCard.jsx';
import { adminApi } from '../../api/client.js';

const fmtSize = (n) => {
  const bytes = Number(n || 0);
  if (bytes >= 1024 * 1024 * 1024) return (bytes / 1024 / 1024 / 1024).toFixed(2) + ' GB';
  return (bytes / 1024 / 1024).toFixed(2) + ' MB';
};

export default function AVectorDb() {
  const { showToast } = useToast();
  const [d, setD] = useState(null);
  const [reindexing, setReindexing] = useState(false);

  const load = async () => {
    try {
      const data = await adminApi.knowledgeOverview();
      setD(data);
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const activeJobs = (d?.tacVu?.cho || 0) + (d?.tacVu?.dangChay || 0);

  useEffect(() => {
    if (!activeJobs) return undefined;
    const timer = setInterval(load, 3500);
    return () => clearInterval(timer);
  }, [activeJobs]);

  if (!d) return <div className="text-sm text-slate-500">Đang tải kho tri thức...</div>;
  const g = d.gemini;
  const online = g?.reachable && g?.status === 'ok';

  return (
    <>
      <PageHeader
        title="Quản Lý Kho Tri Thức (Gemini File Search RAG)"
        action={
          <Badge tone={online ? 'emerald' : 'rose'}>
            {online ? `Gemini RAG Trực tuyến (${g.model})` : 'AI Service Ngoại tuyến / Chưa cấu hình'}
          </Badge>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          icon="database"
          tone="indigo"
          label="Tài liệu trên Gemini Store"
          value={g?.reachable ? g.indexedDocuments : (d.taiLieu?.theoTrangThai?.DA_LAP_CHI_MUC ?? 0)}
        />
        <StatCard
          icon="layers"
          tone="indigo"
          label="Tổng số đoạn văn bản (Chunks)"
          value={d.tongSoDoan ?? 0}
        />
        <StatCard
          icon="hard-drive"
          tone="emerald"
          label="Tổng dung lượng học liệu"
          value={fmtSize(d.taiLieu.tongDungLuongBytes)}
          colorValue
        />
        <StatCard
          icon="zap"
          tone={activeJobs > 0 ? 'amber' : 'emerald'}
          label="Tác vụ lập chỉ mục đang chạy"
          value={activeJobs}
          colorValue
        />
      </div>

      <div className="card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-bold">Phân bố tài liệu & chỉ mục theo môn học</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Đồng bộ trực tiếp giữa MySQL và kho lưu trữ Gemini File Search của dịch vụ AI.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={load} className="text-xs">
              <Icon name="refresh-cw" className="w-3.5 h-3.5" /> Làm mới
            </Button>
            <Button
              onClick={async () => {
                setReindexing(true);
                try {
                  const r = await adminApi.reindexAll({});
                  showToast(
                    r.daXepHang
                      ? `Đã kích hoạt lập chỉ mục lại ${r.daXepHang} tài liệu lên Gemini`
                      : 'Không có tài liệu nào cần lập chỉ mục lại',
                    'success'
                  );
                  await load();
                } catch (e) {
                  showToast(e.message, 'error');
                } finally {
                  setReindexing(false);
                }
              }}
              disabled={reindexing || activeJobs > 0}
              className="text-xs"
            >
              <Icon name="refresh-cw" className={`w-3.5 h-3.5 ${activeJobs > 0 ? 'animate-spin' : ''}`} />
              {activeJobs > 0 ? `Đang xử lý (${activeJobs})...` : 'Lập chỉ mục lại toàn bộ'}
            </Button>
          </div>
        </div>

        <DataTable bare headers={['Mã môn', 'Tên môn học', 'Tổng tài liệu', 'Đã lập chỉ mục', 'Trên Gemini Store', 'Số đoạn', 'Dung lượng']}>
          {d.theoMonHoc.map((s) => (
            <tr key={s.monHocId}>
              <td className="font-mono text-indigo-700 font-semibold">{s.ma}</td>
              <td className="font-medium">{s.ten}</td>
              <td>{s.soTaiLieu}</td>
              <td>
                <Badge tone={s.soDaLapChiMuc > 0 ? 'emerald' : 'slate'}>
                  {s.soDaLapChiMuc}/{s.soTaiLieu}
                </Badge>
              </td>
              <td>
                <Badge tone={s.soTrenGemini > 0 ? 'indigo' : 'slate'}>
                  {s.soTrenGemini} store
                </Badge>
              </td>
              <td>{s.soDoan}</td>
              <td>{fmtSize(s.dungLuongBytes)}</td>
            </tr>
          ))}
        </DataTable>
      </div>
    </>
  );
}
