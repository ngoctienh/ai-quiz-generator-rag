import { Router } from 'express';
import { asyncHandler } from '../../middleware/asyncHandler.js';
import { allowRoles, authenticate } from '../../middleware/authenticate.js';
import * as service from './learning.service.js';

export const learningRouter = Router();
learningRouter.use(authenticate);
learningRouter.use(allowRoles('teacher'));
learningRouter.get('/subjects', asyncHandler(async (req, res) => res.json({ items: await service.getSubjects(req.user) })));
