import { z } from 'zod';

// Thông báo lỗi tiếng Việt cho các trường hợp phổ biến
z.setErrorMap((issue, ctx) => {
  switch (issue.code) {
    case 'invalid_type':
      return { message: issue.received === 'undefined' ? 'Bắt buộc' : 'Sai kiểu dữ liệu' };
    case 'too_small':
      if (issue.type === 'string') {
        return { message: issue.minimum === 1 ? 'Không được để trống' : `Tối thiểu ${issue.minimum} ký tự` };
      }
      if (issue.type === 'array') return { message: `Cần ít nhất ${issue.minimum} phần tử` };
      return { message: `Giá trị tối thiểu là ${issue.minimum}` };
    case 'too_big':
      if (issue.type === 'string') return { message: `Tối đa ${issue.maximum} ký tự` };
      if (issue.type === 'array') return { message: `Tối đa ${issue.maximum} phần tử` };
      return { message: `Giá trị tối đa là ${issue.maximum}` };
    case 'invalid_string':
      if (issue.validation === 'email') return { message: 'Email không hợp lệ' };
      return { message: 'Định dạng không hợp lệ' };
    case 'invalid_enum_value':
      return { message: `Chỉ nhận một trong: ${issue.options.join(', ')}` };
    default:
      return { message: ctx.defaultError };
  }
});

/**
 * validate({ params, query, body }) — kết quả đã parse nằm ở req.valid.{params,query,body}.
 * (Express 5: req.query chỉ đọc, nên không ghi đè lên nó.)
 */
export const validate = (schemas) => (req, _res, next) => {
  req.valid = {};
  for (const key of ['params', 'query', 'body']) {
    if (schemas[key]) req.valid[key] = schemas[key].parse(key === 'body' ? (req.body ?? {}) : req[key]);
  }
  next();
};
