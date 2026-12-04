import { config } from '../config.js';

/**
 * Đọc thông tin collection từ Qdrant (tùy chọn, chỉ khi cấu hình QDRANT_URL).
 * Không bao giờ ném lỗi: Qdrant lỗi thì màn Kho tri thức vẫn hiển thị số liệu từ MySQL.
 */
export async function getCollectionInfo() {
  const { url, apiKey, collection } = config.qdrant;
  if (!url) return null;
  try {
    const res = await fetch(`${url.replace(/\/$/, '')}/collections/${encodeURIComponent(collection)}`, {
      headers: apiKey ? { 'api-key': apiKey } : {},
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return { collection, reachable: true, exists: res.status !== 404, error: `HTTP ${res.status}` };
    const { result } = await res.json();
    return {
      collection,
      reachable: true,
      exists: true,
      status: result.status ?? null,
      pointsCount: result.points_count ?? null,
      indexedVectorsCount: result.indexed_vectors_count ?? null,
    };
  } catch (err) {
    return { collection, reachable: false, error: err.message };
  }
}
