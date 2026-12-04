import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import * as classes from '../services/classService.js';
import { ctxOf } from '../utils/audit.js';
import { idParams, pageQuery } from '../utils/pagination.js';

const classStatus = z.enum(['HOAT_DONG', 'LUU_TRU']);

const listQuery = z.object({
  ...pageQuery,
  size: z.coerce.number().int().min(1).max(200).default(50),
  q: z.string().trim().max(100).default(''),
  trangThai: classStatus.optional(),
});

const createBody = z.object({
  ma: z.string().trim().toUpperCase().min(1).max(30),
  ten: z.string().trim().min(1).max(100),
  namHoc: z.string().trim().max(20).nullable().optional(),
  trangThai: classStatus.optional(),
});
const updateBody = createBody.partial();

const studentsBody = z.object({ sinhVienIds: z.array(z.number().int().positive()).min(1).max(200) });
const classStudentParams = z.object({
  id: z.coerce.number().int().positive(),
  sinhVienId: z.coerce.number().int().positive(),
});

const assignCreateBody = z.object({
  monHocId: z.number().int().positive(),
  giangVienId: z.number().int().positive(),
  hocKy: z.string().trim().max(20).nullable().optional(),
});
const assignUpdateBody = z.object({
  giangVienId: z.number().int().positive().optional(),
  hocKy: z.string().trim().max(20).nullable().optional(),
});

export const classRoutes = Router();

classRoutes.get('/', validate({ query: listQuery }), async (req, res) => {
  res.json(await classes.listClasses(req.valid.query));
});
// Phải khai báo trước '/:id' để không bị hiểu nhầm là id lớp
classRoutes.get('/assignable-teachers', async (_req, res) => {
  res.json({ items: await classes.listAssignableTeachers() });
});
classRoutes.post('/', validate({ body: createBody }), async (req, res) => {
  res.status(201).json(await classes.createClass(req.valid.body, ctxOf(req)));
});
classRoutes.get('/:id', validate({ params: idParams }), async (req, res) => {
  res.json(await classes.getClass(req.valid.params.id));
});
classRoutes.put('/:id', validate({ params: idParams, body: updateBody }), async (req, res) => {
  res.json(await classes.updateClass(req.valid.params.id, req.valid.body, ctxOf(req)));
});
classRoutes.delete('/:id', validate({ params: idParams }), async (req, res) => {
  await classes.deleteClass(req.valid.params.id, ctxOf(req));
  res.status(204).end();
});

// Sinh viên trong lớp
classRoutes.get('/:id/students', validate({ params: idParams }), async (req, res) => {
  res.json(await classes.listClassStudents(req.valid.params.id));
});
classRoutes.post('/:id/students', validate({ params: idParams, body: studentsBody }), async (req, res) => {
  res.status(201).json(await classes.addClassStudents(req.valid.params.id, req.valid.body.sinhVienIds, ctxOf(req)));
});
classRoutes.delete('/:id/students/:sinhVienId', validate({ params: classStudentParams }), async (req, res) => {
  await classes.removeClassStudent(req.valid.params.id, req.valid.params.sinhVienId, ctxOf(req));
  res.status(204).end();
});

// Môn học + giảng viên phụ trách của lớp
classRoutes.get('/:id/subjects', validate({ params: idParams }), async (req, res) => {
  res.json(await classes.listAssignments(req.valid.params.id));
});
classRoutes.post('/:id/subjects', validate({ params: idParams, body: assignCreateBody }), async (req, res) => {
  res.status(201).json(await classes.createAssignment(req.valid.params.id, req.valid.body, ctxOf(req)));
});

export const classSubjectRoutes = Router();

classSubjectRoutes.put('/:id', validate({ params: idParams, body: assignUpdateBody }), async (req, res) => {
  res.json(await classes.updateAssignment(req.valid.params.id, req.valid.body, ctxOf(req)));
});
classSubjectRoutes.delete('/:id', validate({ params: idParams }), async (req, res) => {
  await classes.deleteAssignment(req.valid.params.id, ctxOf(req));
  res.status(204).end();
});
