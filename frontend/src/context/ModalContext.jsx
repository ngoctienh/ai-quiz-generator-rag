import { createContext, useCallback, useContext, useMemo, useState } from 'react';

const ModalContext = createContext(null);

/**
 * Quản lý các modal dùng chung toàn app:
 *  - citation        : trích dẫn slide      { title, page }
 *  - forgot          : khôi phục mật khẩu   { email }
 *  - topicQuestions  : danh sách câu hỏi    topicId
 *  - form            : form CRUD tổng quát  { title, fields, initialValues, onSubmit }
 */
export function ModalProvider({ children }) {
  const [citation, setCitation] = useState(null);
  const [forgot, setForgot] = useState(null);
  const [topicQuestions, setTopicQuestions] = useState(null);
  const [form, setForm] = useState(null);

  const openCitation = useCallback((title, page) => setCitation({ title, page }), []);
  const closeCitation = useCallback(() => setCitation(null), []);

  const openForgot = useCallback((email = '') => setForgot({ email }), []);
  const closeForgot = useCallback(() => setForgot(null), []);

  const openTopicQuestions = useCallback((topicId) => setTopicQuestions(topicId), []);
  const closeTopicQuestions = useCallback(() => setTopicQuestions(null), []);

  // `key` đổi mỗi lần mở -> FormModal được mount mới, state reset
  const openForm = useCallback((config) => setForm({ ...config, key: Date.now() }), []);
  const closeForm = useCallback(() => setForm(null), []);

  const value = useMemo(
    () => ({
      citation, forgot, topicQuestions, form,
      openCitation, closeCitation,
      openForgot, closeForgot,
      openTopicQuestions, closeTopicQuestions,
      openForm, closeForm,
    }),
    [
      citation, forgot, topicQuestions, form,
      openCitation, closeCitation, openForgot, closeForgot,
      openTopicQuestions, closeTopicQuestions, openForm, closeForm,
    ]
  );

  return <ModalContext.Provider value={value}>{children}</ModalContext.Provider>;
}

export function useModals() {
  const ctx = useContext(ModalContext);
  if (!ctx) throw new Error('useModals phải nằm trong <ModalProvider>');
  return ctx;
}
