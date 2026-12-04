import Button from '../ui/Button.jsx';
import Modal, { ModalHeader } from '../ui/Modal.jsx';

export default function CitationModal({ citation, onClose }) {
  return (
    <Modal onClose={onClose}>
      <ModalHeader
        tinted
        icon="file-text"
        title={`${citation.title} (Trang ${citation.page})`}
        onClose={onClose}
      />
      <div className="p-5 space-y-4 text-xs">
        <div className="p-4 rounded-xl bg-indigo-50 border border-indigo-100 text-slate-700 leading-relaxed italic">
          "Kiến trúc RAG đưa trực tiếp tài liệu tham chiếu vào ngữ cảnh. Mô hình luôn dựa vào nội dung thực tế từ giáo trình, giảm thiểu hiện tượng nhầm lẫn kiến thức..."
        </div>
        <div className="flex justify-end">
          <Button onClick={onClose} className="text-xs py-2">Đóng</Button>
        </div>
      </div>
    </Modal>
  );
}
