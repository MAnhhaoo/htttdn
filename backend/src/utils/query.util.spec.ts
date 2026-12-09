import { QueryUtilService, parseOrSearchTerms } from './query.util';

describe('QueryUtilService — Comma OR keyword search', () => {
  const queryUtil = new QueryUtilService();

  it('keeps multi-word phrases intact when there is no comma', () => {
    expect(parseOrSearchTerms('đồng hồ casio')).toEqual(['đồng hồ casio']);
    expect(parseOrSearchTerms('laptop asus')).toEqual(['laptop asus']);
  });

  it('splits comma-separated keywords into OR terms and ignores blank items', () => {
    expect(parseOrSearchTerms('laptop, đồng hồ, , áo thun')).toEqual([
      'laptop',
      'đồng hồ',
      'áo thun',
    ]);
  });

  it('builds single condition for 1 term and Prisma OR for multiple comma-separated terms', () => {
    expect(
      queryUtil.createOrSearchCondition('đồng hồ', (term) => ({
        name: { contains: term, mode: 'insensitive' },
      })),
    ).toEqual({
      name: { contains: 'đồng hồ', mode: 'insensitive' },
    });

    expect(
      queryUtil.createOrSearchCondition('laptop, đồng hồ', (term) => ({
        name: { contains: term, mode: 'insensitive' },
      })),
    ).toEqual({
      OR: [
        { name: { contains: 'laptop', mode: 'insensitive' } },
        { name: { contains: 'đồng hồ', mode: 'insensitive' } },
      ],
    });
  });

  it('returns empty object for blank query', () => {
    expect(
      queryUtil.createOrSearchCondition(' ,  ', (term) => ({ name: term })),
    ).toEqual({});
  });
});

