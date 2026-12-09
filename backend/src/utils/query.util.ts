const MAX_OR_TERMS = 6;

// Tách chuỗi tìm kiếm theo dấu phẩy "," để tìm theo điều kiện HOẶC (giữ nguyên cụm từ có dấu cách như "đồng hồ")
export function parseOrSearchTerms(search?: string): string[] {
  const raw = search?.trim();
  if (!raw) return [];

  return raw
    .split(',')
    .map((term) => term.trim())
    .filter(Boolean)
    .slice(0, MAX_OR_TERMS);
}

export class QueryUtilService {
  // Dựng điều kiện tìm kiếm đơn giản chứa chuỗi trên nhiều trường (OR giữa các trường)
  createStringSearchCondition(search: string | undefined, fields: string[]) {
    const keyword = search?.trim();

    if (!keyword) {
      return {};
    }

    return {
      OR: fields.map((field) => ({
        [field]: {
          contains: keyword,
          mode: 'insensitive',
        },
      })),
    };
  }

  // Dựng điều kiện tìm kiếm HOẶC theo dấu phẩy "," (mỗi cụm từ khớp nếu xuất hiện trong bất kỳ trường nào được chỉ định)
  createOrSearchCondition<TWhere extends Record<string, unknown>>(
    search: string | undefined,
    buildTermCondition: (term: string) => TWhere,
  ): TWhere | Record<string, never> {
    const terms = parseOrSearchTerms(search);
    if (terms.length === 0) {
      return {};
    }

    if (terms.length === 1) {
      return buildTermCondition(terms[0]);
    }

    // Nhiều cụm từ ngăn cách bằng dấu "," -> ghép bằng OR (HOẶC)
    return {
      OR: terms.map((term) => buildTermCondition(term)),
    } as unknown as TWhere;
  }
}

export const queryUtil = new QueryUtilService();
