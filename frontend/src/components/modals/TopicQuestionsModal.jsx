import { useApp } from '../../context/AppContext.jsx';
import { useData } from '../../context/DataContext.jsx';
import Badge from '../ui/Badge.jsx';
import Button from '../ui/Button.jsx';
import Icon from '../ui/Icon.jsx';
import Modal, { ModalHeader } from '../ui/Modal.jsx';

export default function TopicQuestionsModal({ topicId, onClose }) {
  const { topics, questions } = useData();
  const { navigate } = useApp();
  const topic = topics.find((t) => t.id === topicId);
  if (!topic) return null;

  const startQuiz = () => {
    onClose();
    navigate('quiz');
  };

  return (
    <Modal maxWidth="max-w-xl" onClose={onClose} className="flex flex-col max-h-[85vh]">
      <ModalHeader title={`Câu hỏi: ${topic.title}`} onClose={onClose} />
      <div className="p-4 overflow-y-auto space-y-2.5 text-xs">
        {questions.map((q, i) => (
          <div key={q.id} className="p-3 rounded-xl border border-slate-200 space-y-1 bg-slate-50/50">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-indigo-600">Câu {i + 1}</span>
              <Badge tone="slate">{q.ch}</Badge>
            </div>
            <p className="text-xs font-semibold text-slate-900">{q.text}</p>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between px-5 py-4 border-t border-slate-100">
        <span className="text-xs text-slate-400">{questions.length} câu hỏi mẫu</span>
        <Button onClick={startQuiz} className="text-xs py-2">
          <Icon name="play" className="w-3.5 h-3.5" />
          Bắt đầu làm bài
        </Button>
      </div>
    </Modal>
  );
}
