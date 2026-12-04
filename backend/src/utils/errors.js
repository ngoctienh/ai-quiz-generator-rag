export class HttpError extends Error {
  constructor(status, message, fieldErrors) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

export const badRequest = (m, f) => new HttpError(400, m, f);
export const unauthorized = (m = 'Chưa đăng nhập hoặc phiên đã hết hạn') => new HttpError(401, m);
export const forbidden = (m = 'Bạn không có quyền thực hiện thao tác này') => new HttpError(403, m);
export const notFound = (m = 'Không tìm thấy dữ liệu') => new HttpError(404, m);
export const conflict = (m) => new HttpError(409, m);
