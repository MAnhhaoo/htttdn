const MAX_OR_TERMS = 6;

// Tách chuỗi tìm kiếm theo dấu phẩy "," để tìm kiếm HOẶC (giữ nguyên cụm từ có dấu cách)
export function parseOrSearchTerms(search) {
  const raw = typeof search === 'string' ? search.trim() : '';
  if (!raw) return [];

  return raw
    .split(',')
    .map((term) => term.trim())
    .filter(Boolean)
    .slice(0, MAX_OR_TERMS);
}

