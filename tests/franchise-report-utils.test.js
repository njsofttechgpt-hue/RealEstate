import { describe, expect, test } from 'vitest';
import { projectNameFromRows, sortReportRows } from '../src/pages/franchiseReportUtils.js';

describe('franchise report helpers', () => {
  test('sorts numeric and localized date values in both directions', () => {
    const rows = [{ AMOUNT: '10' }, { AMOUNT: '2' }, { AMOUNT: '30' }];
    expect(sortReportRows(rows, 'AMOUNT', 'asc').map(row => row.AMOUNT)).toEqual(['2', '10', '30']);
    expect(sortReportRows(rows, 'AMOUNT', 'desc').map(row => row.AMOUNT)).toEqual(['30', '10', '2']);

    const dated = [{ DATE: '31/01/2026' }, { DATE: '02/02/2026' }, { DATE: '01/01/2026' }];
    expect(sortReportRows(dated, 'DATE', 'asc').map(row => row.DATE)).toEqual(['01/01/2026', '31/01/2026', '02/02/2026']);
  });

  test('uses only project names present in report data and never invents All Projects', () => {
    expect(projectNameFromRows([{ PROJECT_NAME: 'North' }, { PROJECT_NAME: 'North' }])).toBe('North');
    expect(projectNameFromRows([{ PROJECT_NAME: 'North' }, { PROJECT_NAME: 'South' }])).toBe('Multiple Projects');
    expect(projectNameFromRows([{ CUSTOMER_NAME: 'Customer' }])).toBe('');
    expect(projectNameFromRows([])).toBe('');
  });
});
