import { useEffect, useState } from 'react';
import { useToast } from '../../context/ToastContext.jsx';
import { adminApi } from '../../api/client.js';
import Badge from '../../components/ui/Badge.jsx';
import Button from '../../components/ui/Button.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';

const GEMINI_PRESET = {
  moHinhLlm: 'gemini-3.5-flash-lite',
  moHinhEmbedding: 'gemini-file-search',
  moHinhReranker: 'gemini-grounding-rerank',
  kichThuocDoan: 900,
  doChongLap: 120,
  topK: 20,
  topNRerank: 5,
  nhietDo: 0.2,
  promptHeThong:
    'Bạn là Trợ lý AI học tập của hệ thống EduSmart. Chỉ trả lời kiến thức môn học dựa trên các tài liệu giáo trình đã truy xuất qua Gemini File Search. Nếu tài liệu không có thông tin, hãy nói rõ không tìm thấy căn cứ trong tài liệu học phần, tuyệt đối không suy đoán. Giải thích sư phạm, súc tích bằng tiếng Việt.',
};

const TEXT_FIELDS = [
  ['moHinhLlm', 'Mô hình ngôn ngữ lớn (LLM)', 'VD: gemini-3.5-flash-lite, gemini-3-flash-preview'],
  ['moHinhEmbedding', 'Cơ chế lập chỉ mục / Embedding', 'VD: gemini-file-search'],
  ['moHinhReranker', 'Cơ chế xếp hạng trích dẫn (Reranker)', 'VD: gemini-grounding-rerank'],
];

const NUM_FIELDS = [
  ['kichThuocDoan', 'Kích thước đoạn văn bản (ký tự)', '1'],
  ['doChongLap', 'Độ chồng lấp giữa các đoạn (ký tự)', '1'],
  ['topK', 'Top-K truy xuất ứng viên', '1'],
  ['topNRerank', 'Top-N đoạn giữ lại sau xếp hạng', '1'],
  ['nhietDo', 'Nhiệt độ sinh câu trả lời (0.0 – 2.0)', '0.05'],
];

export default function AAiConfig() {
  const { showToast } = useToast();
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    adminApi.aiConfig().then(setForm).catch((e) => showToast(e.message, 'error'));
  }, []);

  const set = (k, v) =>
    setForm((x) => ({
      ...x,
      [k]: ['kichThuocDoan', 'doChongLap', 'topK', 'topNRerank'].includes(k)
        ? Number(v)
        : k === 'nhietDo'
          ? Number(v)
          : v,
    }));

  const applyGeminiPreset = () => {
    setForm((prev) => ({ ...prev, ...GEMINI_PRESET }));
    showToast('Đã điền bộ tham số chuẩn Gemini File Search RAG — bấm "Lưu cấu hình" để áp dụng.', 'info');
  };

  const save = async () => {
    setSaving(true);
    try {
      await adminApi.saveAiConfig(form);
      setForm(await adminApi.aiConfig());
      showToast('Đã lưu phiên bản cấu hình AI mới và áp dụng ngay cho toàn hệ thống!', 'success');
    } catch (e) {
      showToast(e.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  if (!form) return <div className="text-sm text-slate-500">Đang tải cấu hình AI...</div>;
  const isLegacyModel = form.moHinhLlm && !String(form.moHinhLlm).toLowerCase().startsWith('gemini-');

  return (
    <>
      <PageHeader
        title="Quản Lý Cấu Hình AI & RAG"
        action={
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={applyGeminiPreset} className="text-xs">
              Áp mẫu chuẩn Gemini RAG
            </Button>
            <Button onClick={save} disabled={saving} className="text-xs">
              {saving ? 'Đang lưu...' : 'Lưu cấu hình'}
            </Button>
          </div>
        }
      />

      <div className="card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <Badge tone="indigo">Phiên bản #{form.soPhienBan ?? 1}</Badge>
            <span>Cấu hình này được áp dụng trực tiếp cho Trợ lý AI, Sinh câu hỏi RAG và Tách đoạn tài liệu.</span>
          </div>
          {isLegacyModel && (
            <Badge tone="amber">
              Tên model hiện tại ({form.moHinhLlm}) là cấu hình cũ — hệ thống tự động dùng model Gemini mặc định trong .env
            </Badge>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          {TEXT_FIELDS.map(([k, label, placeholder]) => (
            <div key={k}>
              <label className="font-semibold text-slate-700 block mb-1">{label}</label>
              <input
                className="input w-full"
                placeholder={placeholder}
                value={form[k] ?? ''}
                onChange={(e) => set(k, e.target.value)}
              />
            </div>
          ))}

          {NUM_FIELDS.map(([k, label, step]) => (
            <div key={k}>
              <label className="font-semibold text-slate-700 block mb-1">{label}</label>
              <input
                className="input w-full"
                type="number"
                step={step}
                value={form[k] ?? 0}
                onChange={(e) => set(k, e.target.value)}
              />
            </div>
          ))}

          <div className="md:col-span-2">
            <label className="font-semibold text-slate-700 block mb-1">
              Prompt hệ thống (System Instruction cho AI Agent & RAG)
            </label>
            <textarea
              className="input w-full"
              rows="6"
              value={form.promptHeThong ?? ''}
              onChange={(e) => set('promptHeThong', e.target.value)}
            />
          </div>
        </div>
      </div>
    </>
  );
}
