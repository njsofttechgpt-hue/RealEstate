// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import CustomerstatementPage from '../src/pages/customerstatement.jsx';
import { getCustomerStatement, getCustomerStatementPageData, saveFollowUp } from '../src/services/sacchidanandApi.js';

vi.mock('../src/services/sacchidanandApi.js', () => ({
  getCustomerStatementPageData: vi.fn(),
  getCustomerStatement: vi.fn(),
  getCustomerStatementInitialSelection: vi.fn(),
  saveFollowUp: vi.fn()
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

test('customer statement and print use the customer company name instead of the All selection label', async () => {
  const customer = { SRNO: '42', CUST_DETAILS: 'Alice Customer', PLOT_NO: 'A-1', PURCHASE_CODE: '1' };
  getCustomerStatementPageData.mockResolvedValue({ statuses: [], projects: [] });
  getCustomerStatement.mockImplementation(async (_cp, _type, _project, srno) => srno === '0'
    ? { rows: [customer], details: [], transactions: [], followUps: [] }
    : { rows: [], details: [{ FULL_NAME: 'Actual Company Full Name' }], transactions: [], followUps: [{ TDATE: '2026-12-15', REMARK: 'Call again' }] });

  render(<MemoryRouter><CustomerstatementPage
    companySelection={{ selected: { code: '0', name: 'All', FULL_NAME: 'All Companies' } }}
    menuList={[{ id: 54, canView: 'Y', canEdit: 'N' }]}
  /></MemoryRouter>);

  await waitFor(() => expect(getCustomerStatement).toHaveBeenCalledWith('0', '0', '0', '0', expect.any(AbortSignal)));
  fireEvent.click(await screen.findByRole('button', { name: 'View customer statement' }));
  expect(await screen.findByText('Actual Company Full Name')).toBeTruthy();
  expect(document.querySelectorAll('#cs-follow-panel .card')).toHaveLength(1);
  expect(document.getElementById('cs-follow-panel').textContent).toContain('Follow-Up History');
  const historyItem = document.querySelector('#cs-follow-panel .cs-follow-item');
  expect(historyItem.querySelector('.cs-follow-item-date').textContent).toContain('15/12/2026');
  expect(historyItem.querySelector('.cs-follow-item-remark').textContent).toBe('Call again');

  const printWindow = {
    document: { write: vi.fn(), close: vi.fn() },
    focus: vi.fn(),
    print: vi.fn()
  };
  vi.spyOn(window, 'open').mockReturnValue(printWindow);
  vi.spyOn(window, 'setTimeout').mockImplementation(callback => {
    callback();
    return 0;
  });
  fireEvent.click(screen.getAllByRole('button', { name: 'Print' })[1]);

  expect(printWindow.document.write).toHaveBeenCalled();
  const printedHtml = printWindow.document.write.mock.calls[0][0];
  expect(printedHtml.match(/<span>Actual Company Full Name<\/span>/g)).toHaveLength(3);
});

test('keeps follow-up history visible while refreshing after submission', async () => {
  const customer = { SRNO: '42', CUST_DETAILS: 'Alice Customer', PLOT_NO: 'A-1', PURCHASE_CODE: '1' };
  let detailCalls = 0;
  let resolveDetailsRefresh;
  const updatedDetails = new Promise(resolve => { resolveDetailsRefresh = resolve; });
  getCustomerStatementPageData.mockResolvedValue({ statuses: [], projects: [] });
  getCustomerStatement.mockImplementation(async (_cp, _type, _project, srno) => {
    if (srno === '0') return { rows: [customer], details: [], transactions: [], followUps: [] };
    detailCalls += 1;
    if (detailCalls > 1) return updatedDetails;
    return { rows: [], details: [{ FULL_NAME: 'Actual Company Full Name' }], transactions: [], followUps: [{ TDATE: '2026-12-15', REMARK: 'Call again' }] };
  });
  saveFollowUp.mockResolvedValue({ success: true, message: 'Remark updated successfully' });
  window.confirm = vi.fn(() => true);

  render(<MemoryRouter><CustomerstatementPage
    companySelection={{ selected: { code: '0', name: 'All', FULL_NAME: 'All Companies' } }}
    menuList={[{ id: 54, canView: 'Y', canEdit: 'N' }, { id: 55, canView: 'Y', canEdit: 'Y' }]}
  /></MemoryRouter>);

  fireEvent.click(await screen.findByRole('button', { name: 'View customer statement' }));
  expect(await screen.findByText('Call again')).toBeTruthy();
  fireEvent.change(screen.getByLabelText(/Remark/), { target: { value: 'Called customer' } });
  fireEvent.click(screen.getByRole('button', { name: 'Submit Follow-Up' }));

  await waitFor(() => expect(detailCalls).toBe(2));
  expect(screen.getByRole('button', { name: /Submitting/ })).toBeTruthy();
  expect(document.querySelector('#cs-follow-panel .cs-follow-item-remark').textContent).toBe('Call again');
  expect(screen.queryByText('No follow-up history found.')).toBeNull();
  resolveDetailsRefresh({
    rows: [],
    details: [{ FULL_NAME: 'Actual Company Full Name' }],
    transactions: [],
    followUps: [{ TDATE: '2026-12-19', REMARK: 'Called customer' }]
  });
  expect(await screen.findByText('Called customer')).toBeTruthy();
  expect(await screen.findByText('Remark updated successfully')).toBeTruthy();
});

test('shows follow-up history loading state while customer details are being fetched', async () => {
  const customer = { SRNO: '42', CUST_DETAILS: 'Alice Customer', PLOT_NO: 'A-1', PURCHASE_CODE: '1' };
  let resolveDetails;
  const pendingDetails = new Promise(resolve => { resolveDetails = resolve; });
  getCustomerStatementPageData.mockResolvedValue({ statuses: [], projects: [] });
  getCustomerStatement.mockImplementation((_cp, _type, _project, srno) => srno === '0'
    ? Promise.resolve({ rows: [customer], details: [], transactions: [], followUps: [] })
    : pendingDetails);

  render(<MemoryRouter><CustomerstatementPage
    companySelection={{ selected: { code: '1', name: 'Test Company' } }}
    menuList={[{ id: 54, canView: 'Y', canEdit: 'N' }]}
  /></MemoryRouter>);

  fireEvent.click(await screen.findByRole('button', { name: 'View customer statement' }));
  expect(await screen.findByText('Loading follow-up history...')).toBeTruthy();
  expect(screen.queryByText('No follow-up history found.')).toBeNull();
  resolveDetails({ rows: [], details: [], transactions: [], followUps: [{ TDATE: '2026-12-19', REMARK: 'Customer called' }] });
  expect(await screen.findByText('Customer called')).toBeTruthy();
});
