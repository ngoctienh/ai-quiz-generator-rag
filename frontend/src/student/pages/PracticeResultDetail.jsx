import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { practiceExamService } from '../../services/practiceExamService';
import { fmtDateTime, lamBaiUrl } from '../../utils/format';
import KetQua from '../components/KetQua';

// Xem lại 1 lần làm bài ôn tập: /ket-qua/on-tap/:id
export default function PracticeResultDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError('');
    practiceExamService
      .historyDetail(id)
      .then((r) => !cancelled && setData(r))
      .catch((e) => !cancelled && setError(e.message));
    return () => { cancelled = true; };
  }, [id]);

  const back = (
    <Link to="/ket-qua" className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-indigo-600">
      <ArrowLeft className="w-4 h-4" /> Quay lại kết quả
    </Link>
  );

  if (error) return <>{back}<p className="text-sm text-rose-600">{error}</p></>;
  if (!data) return <div className="flex justify-center py-20 text-slate-400"><Loader2 className="w-6 h-6 animate-spin" /></div>;

  return (
    <>
      {back}
      <p className="text-xs text-slate-400">Làm lúc {fmtDateTime(data.ngay)}</p>
      <KetQua result={{ ...data, ketquaId: Number(id) }} onRetry={() => navigate(lamBaiUrl(data.loai, data.noidungId))} />
    </>
  );
}
