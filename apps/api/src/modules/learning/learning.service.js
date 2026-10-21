import * as repository from './learning.repository.js';

export const getSubjects = (user) => repository.teacherSubjects(user.id);
