import { expect, test } from 'vitest';
import { statementCompanyWatermark } from '../src/pages/transaction.jsx';

test.each([false, true])('statement watermark repeats escaped company name three times (print=%s)', print => {
  const watermark = statementCompanyWatermark('Acme & Partners', print);

  expect(watermark.match(/Acme &amp; Partners/g)).toHaveLength(3);
  expect(watermark).toContain(`position:${print ? 'fixed' : 'absolute'}`);
});

test('statement watermark is omitted when company name is unavailable', () => {
  expect(statementCompanyWatermark('')).toBe('');
});
