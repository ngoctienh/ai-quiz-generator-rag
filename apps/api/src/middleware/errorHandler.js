export function errorHandler(error, _req, res, _next) {
  let status = error.status ?? 500;
  let message = error.message;
  let details = error.details;
  if (error.name === 'ZodError') { status = 400; message = 'Du lieu gui len khong hop le.'; details = error.issues; }
  if (error.name === 'MulterError') {
    status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    message = error.code === 'LIMIT_FILE_SIZE' ? 'Tep vuot qua gioi han 50 MB.' : 'Tep tai len khong hop le.';
  }
  if (error.code === 'ER_DUP_ENTRY') { status = 409; message = 'Du lieu da ton tai trong he thong.'; }
  if (status >= 500) console.error(error);
  res.status(status).json({
    error: status >= 500 ? 'May chu gap loi. Vui long thu lai sau.' : message,
    ...(details ? { details } : {})
  });
}
