import { ZodError } from 'zod';
import { HttpError } from '../utils/errors.js';

const STATUS_TEXT = {
  400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found',
  409: 'Conflict', 413: 'Payload Too Large', 429: 'Too Many Requests', 500: 'Internal Server Error',
};

// Khóa UNIQUE trong schema -> thông báo dễ hiểu
const DUPLICATE_MESSAGES = {
  'nguoi_dung.email': 'Email đã được sử dụng',
  'nguoi_dung.ma_nguoi_dung': 'Mã người dùng đã tồn tại',
  'lop_hoc.ma': 'Mã lớp đã tồn tại',
  'mon_hoc.ma': 'Mã môn học đã tồn tại',
  'lop_mon_hoc.uq_lop_mon': 'Lớp này đã được gán môn học đó',
  'quyen.ma': 'Mã quyền đã tồn tại',
};

function duplicateMessage(err) {
  const key = /for key '([^']+)'/.exec(err.sqlMessage ?? err.message)?.[1];
  return (key && DUPLICATE_MESSAGES[key]) || 'Dữ liệu bị trùng';
}

export function notFoundHandler(req, _res, next) {
  next(new HttpError(404, `Không tìm thấy ${req.method} ${req.path}`));
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  let status = 500;
  let message = 'Đã xảy ra lỗi hệ thống';
  let fieldErrors;

  if (err instanceof HttpError) {
    ({ status, message, fieldErrors } = err);
  } else if (err instanceof ZodError) {
    status = 400;
    message = 'Dữ liệu không hợp lệ';
    fieldErrors = {};
    for (const issue of err.issues) fieldErrors[issue.path.join('.') || '_'] ??= issue.message;
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Nội dung JSON gửi lên không đọc được';
  } else if (err.type === 'entity.too.large') {
    status = 413;
    message = 'Nội dung gửi lên quá lớn';
  } else if (err.code === 'ER_DUP_ENTRY') {
    status = 409;
    message = duplicateMessage(err);
  } else if (err.code === 'ER_ROW_IS_REFERENCED_2') {
    status = 409;
    message = 'Dữ liệu đang được sử dụng ở nơi khác nên không thể xóa';
  } else if (err.code === 'ER_NO_REFERENCED_ROW_2') {
    status = 400;
    message = 'Tham chiếu tới dữ liệu không tồn tại';
  } else {
    console.error(err);
  }

  res.status(status).json({
    status,
    error: STATUS_TEXT[status] ?? 'Error',
    message,
    ...(fieldErrors && { fieldErrors }),
    timestamp: new Date().toISOString(),
  });
}
