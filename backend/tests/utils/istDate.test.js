const { istDateString } = require('../../utils/istDate');

test('istDateString uses IST, not UTC', () => {
  expect(istDateString(new Date('2026-12-04T20:00:00Z'))).toBe('2026-12-05'); // 01:30 IST
  expect(istDateString(new Date('2026-12-05T18:29:00Z'))).toBe('2026-12-05'); // 23:59 IST
});
