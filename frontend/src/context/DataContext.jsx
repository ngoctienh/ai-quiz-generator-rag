import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { INITIAL_PENDING_AI, INITIAL_QUESTIONS, INITIAL_STUDENTS, INITIAL_TEACHERS, INITIAL_TOPICS } from '../data/mockData.js';
import { adminApi } from '../api/client.js';
import { nextNumericId } from '../utils/format.js';

const DataContext = createContext(null);

const studentView = (s) => ({
  dbId: s.id,
  id: s.maNguoiDung,
  name: s.hoTen,
  email: s.email,
  cls: (s.lop ?? []).map((l) => l.ma ?? l.ten).join(', ') || 'Chưa xếp lớp',
  lopIds: (s.lop ?? []).map((l) => l.id),
  score: 0,
  status: s.trangThai,
});
const teacherView = (t) => ({
  dbId: t.id,
  id: t.maNguoiDung,
  name: t.hoTen,
  email: t.email,
  dept: 'Giảng viên',
  status: t.trangThai,
});

export function DataProvider({ children }) {
  const [questions, setQuestions] = useState(INITIAL_QUESTIONS);
  const [topics, setTopics] = useState(INITIAL_TOPICS);
  const [students, setStudents] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [pendingAI, setPendingAI] = useState(INITIAL_PENDING_AI);
  const [loadingUsers, setLoadingUsers] = useState(true);

  const reloadUsers = useCallback(async () => {
    setLoadingUsers(true);
    try {
      const [sv, gv] = await Promise.all([adminApi.students(), adminApi.teachers()]);
      setStudents((sv.items ?? []).map(studentView));
      setTeachers((gv.items ?? []).map(teacherView));
    } finally {
      setLoadingUsers(false);
    }
  }, []);

  useEffect(() => { reloadUsers().catch(console.error); }, [reloadUsers]);

  const addQuestion = useCallback((q) => setQuestions((prev) => [...prev, { ...q, id: nextNumericId(prev, 100) }]), []);
  const updateQuestion = useCallback((id, patch) => setQuestions((prev) => prev.map((q) => (q.id === id ? { ...q, ...patch } : q))), []);
  const deleteQuestion = useCallback((id) => setQuestions((prev) => prev.filter((q) => q.id !== id)), []);

  const addTopic = useCallback((t) => setTopics((prev) => [...prev, { ...t, id: nextNumericId(prev) }]), []);
  const updateTopic = useCallback((id, patch) => setTopics((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t))), []);
  const deleteTopic = useCallback((id) => setTopics((prev) => prev.filter((t) => t.id !== id)), []);

  const addStudent = useCallback(async (s) => {
    await adminApi.createStudent({ maNguoiDung: s.id, hoTen: s.name, email: s.email, matKhau: s.password || undefined, lopIds: s.lopIds });
    await reloadUsers();
  }, [reloadUsers]);
  const updateStudent = useCallback(async (id, patch) => {
    const current = students.find((s) => s.id === id);
    if (!current) return;
    const body = { hoTen: patch.name, email: patch.email };
    if (patch.lopIds !== undefined) body.lopIds = patch.lopIds;
    if (patch.password) body.matKhau = patch.password;
    await adminApi.updateStudent(current.dbId, body);
    await reloadUsers();
  }, [students, reloadUsers]);
  const deleteStudent = useCallback(async (id) => {
    const current = students.find((s) => s.id === id);
    if (!current) return;
    await adminApi.deleteStudent(current.dbId);
    await reloadUsers();
  }, [students, reloadUsers]);

  const addTeacher = useCallback(async (t) => {
    await adminApi.createTeacher({ maNguoiDung: t.id, hoTen: t.name, email: t.email, matKhau: t.password || undefined });
    await reloadUsers();
  }, [reloadUsers]);
  const updateTeacher = useCallback(async (id, patch) => {
    const current = teachers.find((t) => t.id === id);
    if (!current) return;
    const body = { hoTen: patch.name, email: patch.email };
    if (patch.password) body.matKhau = patch.password;
    await adminApi.updateTeacher(current.dbId, body);
    await reloadUsers();
  }, [teachers, reloadUsers]);
  const deleteTeacher = useCallback(async (id) => {
    const current = teachers.find((t) => t.id === id);
    if (!current) return;
    await adminApi.deleteTeacher(current.dbId);
    await reloadUsers();
  }, [teachers, reloadUsers]);

  const addPendingAI = useCallback((item) => setPendingAI((prev) => [...prev, item]), []);
  const removePendingAI = useCallback((id) => setPendingAI((prev) => prev.filter((x) => x.id !== id)), []);

  const value = useMemo(() => ({
    questions, addQuestion, updateQuestion, deleteQuestion,
    topics, addTopic, updateTopic, deleteTopic,
    students, addStudent, updateStudent, deleteStudent,
    teachers, addTeacher, updateTeacher, deleteTeacher,
    pendingAI, addPendingAI, removePendingAI,
    loadingUsers, reloadUsers,
  }), [questions, addQuestion, updateQuestion, deleteQuestion, topics, addTopic, updateTopic, deleteTopic,
      students, addStudent, updateStudent, deleteStudent, teachers, addTeacher, updateTeacher, deleteTeacher,
      pendingAI, addPendingAI, removePendingAI, loadingUsers, reloadUsers]);

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData phải nằm trong <DataProvider>');
  return ctx;
}
