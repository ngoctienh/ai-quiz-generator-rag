import { Route, Routes } from 'react-router-dom';
import StudentLayout from '../student/components/StudentLayout';
import StudentDashboard from '../student/pages/StudentDashboard';
import StudyPage from '../student/pages/StudyPage';
import PracticeExamDetail from '../student/pages/PracticeExamDetail';
import TakePracticeExam from '../student/pages/TakePracticeExam';
import ExamResultsPage from '../student/pages/ExamResultsPage';
import PracticeResultDetail from '../student/pages/PracticeResultDetail';
import CreatePracticeExam from '../student/pages/CreatePracticeExam';
import HistoryPage from '../student/pages/HistoryPage';
import RecommendationPage from '../student/pages/RecommendationPage';
import StudentProfile from '../student/pages/StudentProfile';
import ChangePassword from '../student/pages/ChangePassword';
import { Navigate } from 'react-router-dom';

// Toàn bộ trang của sinh viên (đã đăng nhập), render trong StudentLayout
export default function StudentRoutes() {
  return (
    <Routes>
      <Route element={<StudentLayout />}>
        <Route index element={<StudentDashboard />} />
        <Route path="on-tap" element={<StudyPage />} />
        <Route path="on-tap/:loai/:id" element={<PracticeExamDetail />} />
        <Route path="lam-bai" element={<TakePracticeExam />} />
        <Route path="ket-qua" element={<ExamResultsPage />} />
        <Route path="ket-qua/on-tap/:id" element={<PracticeResultDetail />} />
        <Route path="tao-de-on-tap" element={<CreatePracticeExam />} />
        <Route path="lich-su" element={<HistoryPage />} />
        <Route path="goi-y" element={<RecommendationPage />} />
        <Route path="ho-so" element={<StudentProfile />} />
        <Route path="doi-mat-khau" element={<ChangePassword />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
