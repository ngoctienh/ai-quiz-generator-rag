/**
 * Bảng dữ liệu. `headers`: mảng chuỗi hoặc { label, className }.
 * `bare` = không bọc trong thẻ card (khi bảng nằm sẵn trong card khác).
 */
export default function DataTable({ headers, children, bare = false }) {
  const table = (
    <table className="table-base">
      <thead>
        <tr>
          {headers.map((h) =>
            typeof h === 'string' ? (
              <th key={h}>{h}</th>
            ) : (
              <th key={h.label} className={h.className}>{h.label}</th>
            )
          )}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  );
  return bare ? table : <div className="card overflow-hidden">{table}</div>;
}
