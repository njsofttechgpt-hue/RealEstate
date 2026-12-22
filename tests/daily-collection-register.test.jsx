// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import DailycollectionregisterPage, { resolveCollectionCompanyName } from '../src/pages/dailycollectionregister.jsx';
import { getCollectionPageData, getCollectionStatement } from '../src/services/sacchidanandApi.js';

const originalClipboard = navigator.clipboard;
const originalCreateObjectURL = URL.createObjectURL;
const originalRevokeObjectURL = URL.revokeObjectURL;

vi.mock('../src/services/sacchidanandApi.js', () => ({
  getCollectionPageData: vi.fn(),
  getCollectionStatement: vi.fn(),
  getPaymentReceipt: vi.fn(),
  projectData: value => value,
  vite_url: 'https://example.test'
}));

afterEach(() => {
  cleanup();
  if (originalClipboard) Object.defineProperty(navigator, 'clipboard', { configurable: true, value: originalClipboard });
  else delete navigator.clipboard;
  if (originalCreateObjectURL) URL.createObjectURL = originalCreateObjectURL;
  else delete URL.createObjectURL;
  if (originalRevokeObjectURL) URL.revokeObjectURL = originalRevokeObjectURL;
  else delete URL.revokeObjectURL;
  vi.clearAllMocks();
});

test('loads the collection report and sends DD/MM/YYYY filters as ISO dates', async () => {
  const transaction = { TDATE: '2026-12-15', REC_NO: 'R-25', CUST_DETAILS: 'Alex Customer', TTYPE: 'EMI', RECEIPT_NO: 'Plot 5', CR: 1250, BV_AMT: 25, SRNO: 92 };
  const deletedReceipt = { DELETE_DATE: '2026-12-15', CUST_DETAILS: 'Deleted Customer', ADDATE: '2026-12-14', PARTICULAR: 'Plot A-5', SRNO: 'D-10', AMOUNT: 500, AGENT_NAME: 'Agent One', TTYPE: 'EMI' };
  const tables = [[transaction], [{ EMI: 1250, EMI_COUNT: 1, NEW_BUSINESS: 0, NEW_BUSINESS_COUNT: 0, CR: 1250 }], [], [], [], [deletedReceipt]];
  getCollectionPageData.mockResolvedValue({ tables: [[], [], [], [], []] });
  getCollectionStatement.mockResolvedValue({ tables, companyDetails: [{ FULL_NAME: 'Jai Sacchidanand Realty' }], companyAddress: 'Shop 3, Trimurti Nagar, Nagpur' });

  render(<DailycollectionregisterPage companySelection={{ selected: { code: '1', name: 'Test Company', FULL_NAME: 'Jai Sacchidanand Realty', Address: 'Shop 3, Trimurti Nagar, Nagpur' } }} menuList={[{ id: 3, canView: 'Y', canEdit: 'Y' }]} />);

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

test('uses the configured project name for All Companies instead of the All label', () => {
  expect(resolveCollectionCompanyName('0', 'Configured Project Name', 'All', 'All Companies')).toBe('Configured Project Name');
  expect(resolveCollectionCompanyName('1', 'Configured Project Name', 'Selected Company', 'API Company')).toBe('Selected Company');
  expect(resolveCollectionCompanyName('0', ' ', 'All', 'API Company')).toBe('API Company');
});

test('adds a three-repeat company watermark to print, copy and CSV exports', async () => {
  const companyName = 'Jai Sacchidanand Realty';
  getCollectionPageData.mockResolvedValue({ tables: [[], [], [], [], []] });
  getCollectionStatement.mockResolvedValue({ tables: [[], [], [], [], [], []] });
  const clipboard = { writeText: vi.fn().mockResolvedValue() };
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: clipboard });
  let exportedBlob;
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn(blob => { exportedBlob = blob; return 'blob:report'; }) });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  const printWindow = { document: { write: vi.fn(), close: vi.fn() }, focus: vi.fn(), print: vi.fn() };
  vi.spyOn(window, 'open').mockReturnValue(printWindow);

  render(<DailycollectionregisterPage
    companySelection={{ selected: { code: '1', name: companyName, FULL_NAME: companyName } }}
    menuList={[{ id: 3, canView: 'Y', canEdit: 'N' }]}
  />);
  await screen.findByText(companyName);

  fireEvent.click(screen.getByRole('button', { name: /Copy/ }));
  await waitFor(() => expect(clipboard.writeText).toHaveBeenCalledTimes(1));
  expect(clipboard.writeText.mock.calls[0][0].split('\n').slice(0, 3)).toEqual(Array(3).fill(companyName));

  fireEvent.click(screen.getByRole('button', { name: /Export CSV/ }));
  await waitFor(() => expect(exportedBlob).toBeTruthy());
  const csv = await new Promise(resolve => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^\uFEFF/, ''));
    reader.readAsText(exportedBlob);
  });
  expect(csv.split('\r\n').slice(0, 3)).toEqual(Array(3).fill(`"${companyName}"`));

  fireEvent.click(screen.getByRole('button', { name: /Print/ }));
  const printedHtml = printWindow.document.write.mock.calls[0][0];
  expect(printedHtml.match(new RegExp(`<span>${companyName}</span>`, 'g'))).toHaveLength(3);
});
