import { useState } from 'react';
import { useToast } from '../../context/ToastContext.jsx';
import Button from '../ui/Button.jsx';
import Modal, { ModalHeader } from '../ui/Modal.jsx';

export default function ForgotPasswordModal({ initialEmail, onClose }) {
  const { showToast } = useToast();
  const [email, setEmail] = useState(initialEmail);

  const submit = () => {
    onClose();
    showToast('Đã gửi yêu cầu! Kiểm tra email của bạn.', 'success');
  };

  return (
    <Modal maxWidth="max-w-sm" onClose={onClose}>
      <ModalHeader icon="key" title="Khôi Phục Mật Khẩu" onClose={onClose} />
      <div className="p-5 space-y-3 text-xs">
        <p className="text-slate-500">Nhập email để nhận hướng dẫn đặt lại mật khẩu.</p>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="email@edu.vn"
        />
      </div>
      <div className="flex justify-end gap-2 px-5 pb-5">
        <Button variant="secondary" onClick={onClose} className="text-xs py-2">Hủy</Button>
        <Button onClick={submit} className="text-xs py-2">Gửi yêu cầu</Button>
      </div>
    </Modal>
  );
}
