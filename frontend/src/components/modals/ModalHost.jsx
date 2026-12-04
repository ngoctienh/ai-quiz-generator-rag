import { useModals } from '../../context/ModalContext.jsx';
import CitationModal from './CitationModal.jsx';
import ForgotPasswordModal from './ForgotPasswordModal.jsx';
import FormModal from './FormModal.jsx';
import TopicQuestionsModal from './TopicQuestionsModal.jsx';

/** Đặt một lần ở root: render modal nào đang mở. */
export default function ModalHost() {
  const {
    citation, closeCitation,
    forgot, closeForgot,
    topicQuestions, closeTopicQuestions,
    form, closeForm,
  } = useModals();

  return (
    <>
      {citation && <CitationModal citation={citation} onClose={closeCitation} />}
      {forgot && <ForgotPasswordModal initialEmail={forgot.email} onClose={closeForgot} />}
      {topicQuestions !== null && (
        <TopicQuestionsModal topicId={topicQuestions} onClose={closeTopicQuestions} />
      )}
      {form && <FormModal key={form.key} form={form} onClose={closeForm} />}
    </>
  );
}
