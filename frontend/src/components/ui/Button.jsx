const VARIANTS = {
  primary: 'btn-primary',
  secondary: 'btn-secondary',
  danger: 'btn-danger',
  success: 'btn-success',
};

/** Nút theo hệ thống btn-* của bản gốc. Mặc định type="button" để không vô tình submit form. */
export default function Button({ variant = 'primary', className = '', type = 'button', ...props }) {
  return <button type={type} className={`${VARIANTS[variant]} ${className}`} {...props} />;
}
