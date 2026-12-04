import { useState } from 'react';
import Button from '../ui/Button.jsx';
import Modal, { ModalHeader } from '../ui/Modal.jsx';

/**
 * Form CRUD tổng quát, cấu hình bằng `form`:
 * {
 *   title,
 *   fields: [{ name, label, type: 'text'|'email'|'textarea'|'select', placeholder, rows, options, half }],
 *   initialValues,
 *   onSubmit(values)   // trả về false để giữ modal mở (khi validate lỗi)
 * }
 */
function Field({ field, value, onChange }) {
  const common = {
    value,
    onChange: (e) => onChange(field.name, e.target.value),
    placeholder: field.placeholder,
  };

  let control;
  if (field.type === 'textarea') {
    control = <textarea rows={field.rows || 3} {...common} />;
  } else if (field.type === 'select') {
    control = (
      <select {...common}>
        {field.options.map((o) => (
          <option key={o} value={o}>{o}</option>
        ))}
      </select>
    );
  } else {
    control = <input type={field.type || 'text'} {...common} />;
  }

  return (
    <div className={field.half ? '' : 'col-span-2'}>
      <label className="font-semibold block mb-1">{field.label}</label>
      {control}
    </div>
  );
}

export default function FormModal({ form, onClose }) {
  const [values, setValues] = useState(() =>
    Object.fromEntries(
      form.fields.map((f) => [
        f.name,
        form.initialValues?.[f.name] ?? (f.type === 'select' ? f.options[0] : ''),
      ])
    )
  );

  const setField = (name, v) => setValues((prev) => ({ ...prev, [name]: v }));

  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const result = await form.onSubmit(values);
      if (result !== false) onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal onClose={onClose} className="flex flex-col max-h-[90vh]">
      <ModalHeader title={form.title} onClose={onClose} />
      <form onSubmit={handleSubmit} className="flex flex-col min-h-0">
        <div className="p-5 overflow-y-auto grid grid-cols-2 gap-x-2 gap-y-3 text-xs">
          {form.fields.map((f) => (
            <Field key={f.name} field={f} value={values[f.name]} onChange={setField} />
          ))}
        </div>
        <div className="flex justify-end gap-2 px-5 pb-5 border-t border-slate-100 pt-4">
          <Button variant="secondary" onClick={onClose} className="text-xs py-2">Đóng</Button>
          <Button type="submit" disabled={busy} className="text-xs py-2">{busy ? 'Đang lưu...' : 'Lưu'}</Button>
        </div>
      </form>
    </Modal>
  );
}
