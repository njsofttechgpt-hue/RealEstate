// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import DailycollectionregisterPage from '../src/pages/dailycollectionregister.jsx';
import { getCollectionPageData, getCollectionStatement } from '../src/services/sacchidanandApi.js';

vi.mock('../src/services/sacchidanandApi.js', () => ({
  getCollectionPageData: vi.fn(),
  getCollectionStatement: vi.fn(),
  getPaymentReceipt: vi.fn(),
  projectData: value => value,
  vite_url: 'https://example.test'
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

test('loads the collection report and sends DD/MM/YYYY filters as ISO dates', async () => {
  const transaction = { TDATE: '2026-12-15', REC_NO: 'R-25', CUST_DETAILS: 'Alex Customer', TTYPE: 'EMI', RECEIPT_NO: 'Plot 5', CR: 1250, BV_AMT: 25, SRNO: 92 };
  const deletedReceipt = { DELETE_DATE: '2026-12-15', CUST_DETAILS: 'Deleted Customer', ADDATE: '2026-12-14', PARTICULAR: 'Plot A-5', SRNO: 'D-10', AMOUNT: 500, AGENT_NAME: 'Agent One', TTYPE: 'EMI' };
  const tables = [[transaction], [{ EMI: 1250, EMI_COUNT: 1, NEW_BUSINESS: 0, NEW_BUSINESS_COUNT: 0, CR: 1250 }], [], [], [], [deletedReceipt]];
  getCollectionPageData.mockResolvedValue({ tables: [[], [], [], [], []] });
  getCollectionStatement.mockResolvedValue({ tables, companyDetails: [{ FULL_NAME: 'Jai Sacchidanand Realty' }], companyAddress: 'Shop 3, Trimurti Nagar, Nagpur' });

  render(<DailycollectionregisterPage companySelection={{ selected: { code: '1', name: 'Test Company' } }} menuList={[{ id: 3, canView: 'Y', canEdit: 'Y' }]} />);

  const from = screen.getByRole('textbox', { name: 'From Date' });
  const to = screen.getByRole('textbox', { name: 'To Date' });
  expect(from.value).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
  expect(to.value).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
  expect(await screen.findByText('Alex Customer')).toBeTruthy();
  expect(await screen.findByText('Jai Sacchidanand Realty')).toBeTruthy();
  const reportHeading = screen.getByText('Shop 3, Trimurti Nagar, Nagpur').closest('table');
  expect(reportHeading.textContent).toContain(`Daily Collection Register from ${from.value} To ${to.value}`);
  expect(await screen.findByText('No. of Deleted Receipt : 1')).toBeTruthy();
  expect(screen.getByText('Deleted Customer')).toBeTruthy();
  expect(screen.getByText('D-10')).toBeTruthy();
  expect(screen.getByText('Deleted Customer').closest('tr').querySelector('td').textContent).toBe('1');
  await waitFor(() => expect(getCollectionStatement).toHaveBeenCalledTimes(1));
  expect(getCollectionStatement).toHaveBeenNthCalledWith(1, '1', expect.objectContaining({ companyCode: '1' }), expect.any(AbortSignal));

  fireEvent.change(from, { target: { value: '15/12/2026' } });
  fireEvent.change(to, { target: { value: '16/12/2026' } });
  fireEvent.click(screen.getByRole('button', { name: /Search/ }));

  await waitFor(() => expect(getCollectionStatement).toHaveBeenCalledTimes(2));
  expect(getCollectionStatement).toHaveBeenLastCalledWith('1', expect.objectContaining({ fdate: '2026-12-15', tdate: '2026-12-16', companyCode: '1' }), expect.any(AbortSignal));
  expect(screen.getAllByText('15/12/2026').length).toBeGreaterThan(0);
});
