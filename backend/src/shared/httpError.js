import { HttpError as BaseHttpError } from '../utils/errors.js';

// Một kiểu lỗi chung để toàn bộ management routes được middleware xử lý đúng.
export class HttpError extends BaseHttpError {
  constructor(status, message, details) {
    super(status, message, details);
    this.details = details;
  }
}
