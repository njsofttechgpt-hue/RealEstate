// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import FollowupdetailsPage from '../src/pages/followupcustomerdetails.jsx';
import { getFollowUpDetails, getFollowUpPageData, getFollowUpRows, saveFollowUp } from '../src/services/sacchidanandApi.js';

const originalScrollIntoView = window.HTMLElement.prototype.scrollIntoView;

vi.mock('../src/services/sacchidanandApi.js', () => ({
  getFollowUpPageData: vi.fn(),
  getFollowUpRows: vi.fn(),
  getFollowUpDetails: vi.fn(),
  saveFollowUp: vi.fn(),
  getPaymentReceipt: vi.fn(),
  projectData: value => value,
  vite_url: 'https://example.test'
}));

afterEach(() => {
  cleanup();
  if (originalScrollIntoView) window.HTMLElement.prototype.scrollIntoView = originalScrollIntoView;
  else delete window.HTMLElement.prototype.scrollIntoView;
  vi.clearAllMocks();
});

test('loads follow-ups, shows customer history, and refreshes after saving a remark', async () => {
  const row = { SRNO: 87, PURCHASE_CODE: '1', CUST_DTL: 'Alice Customer', MOBILE_NO: '9876543210', OPTION_CONTACT_NO: '1112223333', PLOT_NO: 'A-1', FOLLOW_DATE: '2026-12-15', TOTAL_COST: 5000, TOTAL_PAID: 1000, BALANCE: 4000, REMARK: 'Call again' };
  getFollowUpPageData.mockResolvedValue({ statuses: [{ SRNO: 1, NAME: 'Agreement' }], projects: [{ PROJECT_CODE: 24, NAME: 'North Project' }] });
  getFollowUpRows.mockResolvedValue([row]);
  let resolveInitialDetails;
  const initialDetails = new Promise(resolve => { resolveInitialDetails = resolve; });
  let resolveDetailsRefresh;
  const updatedDetails = new Promise(resolve => { resolveDetailsRefresh = resolve; });
  let detailCalls = 0;
  getFollowUpDetails.mockImplementation(async () => {
    detailCalls += 1;
    if (detailCalls > 1) return updatedDetails;
    return initialDetails;
  });
  const customerDetails = {
    details: [{ FULL_NAME: 'North Project Company', COMPANY_ADDRESS: 'North Road', CUST_DETAILS: 'Alice Customer', ADDR: 'Main Road', MOBILE_NO: '9876543210', OPTION_CONTACT_NO: '1112223333', PROJECT_NAME: 'North Project', PLOT_NO: 'A-1', RATE_AREA_SQ_FT: '500 * 10' }],
    transactions: [{ SRNO: 901, SRNOXT: 1, SHOW_DATE: '2026-12-01', REMARK: 'Payment', RECEIPT_NO: 'R-20', CR: 1000, BALANCE: 4000 }],
    followUps: [{ TDATE: '2026-12-15', REMARK: 'Call again' }]
  };
  saveFollowUp.mockResolvedValue({ success: true, message: 'Remark updated successfully' });
  window.confirm = vi.fn(() => true);

  render(<FollowupdetailsPage companySelection={{ selected: { code: '1', name: 'Test Company' } }} menuList={[{ id: 55, name: 'Follow Up Customer Details', canView: 'Y', canEdit: 'Y' }]} />);

  expect(await screen.findByText('Alice Customer')).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Follow Up Customer Details', level: 1 })).toBeTruthy();
  expect(getFollowUpRows).toHaveBeenCalledWith('1', '0', '0', 'Today', expect.any(AbortSignal));
  window.HTMLElement.prototype.scrollIntoView = vi.fn();
  fireEvent.click(screen.getByRole('button', { name: /Show/ }));
  expect(await screen.findByText('Loading history…')).toBeTruthy();
  resolveInitialDetails(customerDetails);
  expect(await screen.findByText('Main Road')).toBeTruthy();
  expect(screen.getByText('North Project Company')).toBeTruthy();
  expect(screen.getByText('North Road')).toBeTruthy();
  expect(document.querySelectorAll('#fu-followup-panel .fu-history-panel')).toHaveLength(1);
  const historyItem = document.querySelector('#fu-followup-panel .fu-history-item');
  expect(historyItem.querySelector('.fu-subtitle').textContent).toContain('15/12/2026');
  expect(historyItem.querySelector('p').textContent).toBe('Call again');
  expect(screen.getAllByText('Call again')).toHaveLength(2);
  expect(screen.getByText('R-20')).toBeTruthy();

  fireEvent.change(screen.getByLabelText(/Remark/), { target: { value: 'Visit customer' } });
  fireEvent.change(document.getElementById('fu-date-text'), { target: { value: '15/12/2026' } });
  fireEvent.click(screen.getByRole('button', { name: /Save Follow-Up/ }));

  await waitFor(() => expect(saveFollowUp).toHaveBeenCalledWith('87', 'Visit customer', '2026-12-15'));
  await waitFor(() => expect(getFollowUpDetails).toHaveBeenCalledTimes(2));
  expect(screen.getByRole('button', { name: /Submitting/ })).toBeTruthy();
  expect(document.querySelector('#fu-followup-panel .fu-history-item p').textContent).toBe('Call again');
  expect(screen.queryByText('Loading history…')).toBeNull();
  resolveDetailsRefresh({
    details: [{ FULL_NAME: 'North Project Company', COMPANY_ADDRESS: 'North Road', CUST_DETAILS: 'Alice Customer' }],
    transactions: [],
    followUps: [{ TDATE: '2026-12-19', REMARK: 'Visit customer' }]
  });
  expect(await screen.findByText('Visit customer')).toBeTruthy();
  expect((await screen.findByRole('status')).textContent).toContain('Remark updated successfully');
  expect(getFollowUpRows).toHaveBeenCalledTimes(2);
  expect(getFollowUpDetails).toHaveBeenCalledTimes(2);
});

test('sorts customer rows by the selected column in both directions', async () => {
  getFollowUpPageData.mockResolvedValue({ statuses: [], projects: [] });
  getFollowUpRows.mockResolvedValue([
    { SRNO: 1, CUST_DTL: 'Zara Customer', FOLLOW_DATE: '2026-12-15', PLOT_NO: 'B-2', TOTAL_COST: 500, TOTAL_PAID: 100, BALANCE: 400 },
    { SRNO: 2, CUST_DTL: 'Alice Customer', FOLLOW_DATE: '2026-12-14', PLOT_NO: 'A-1', TOTAL_COST: 300, TOTAL_PAID: 200, BALANCE: 100 }
  ]);
  getFollowUpDetails.mockResolvedValue({ details: [], transactions: [], followUps: [] });

  render(<FollowupdetailsPage companySelection={{ selected: { code: '1', name: 'Test Company' } }} menuList={[{ id: 55, canView: 'Y', canEdit: 'Y' }]} />);

  await screen.findByText('Zara Customer');
  const sortButton = screen.getByRole('button', { name: /Customer Name/ });
  const customerNames = () => [...document.querySelectorAll('.fu-list-table tbody .fu-name-cell .fw-semibold')].map(element => element.textContent);

  fireEvent.click(sortButton);
  expect(customerNames()).toEqual(['Alice Customer', 'Zara Customer']);
  fireEvent.click(sortButton);
  expect(customerNames()).toEqual(['Zara Customer', 'Alice Customer']);
});

test('allows follow-up edits for All Companies when menu 55 grants edit', async () => {
  getFollowUpPageData.mockResolvedValue({ statuses: [], projects: [] });
  getFollowUpRows.mockResolvedValue([{ SRNO: 42, CUST_DTL: 'Alice Customer', PLOT_NO: 'A-1' }]);
  getFollowUpDetails.mockResolvedValue({ details: [{ CUST_DETAILS: 'Alice Customer' }], transactions: [], followUps: [] });
  saveFollowUp.mockResolvedValue({ success: true, message: 'Remark updated successfully' });
  window.confirm = vi.fn(() => true);

  render(<FollowupdetailsPage companySelection={{ selected: { code: '0', name: 'All' } }} menuList={[{ id: 55, canView: 'Y', canEdit: 'Y' }]} />);

  window.HTMLElement.prototype.scrollIntoView = vi.fn();
  fireEvent.click(await screen.findByRole('button', { name: 'Add Follow-Up' }));
  fireEvent.change(await screen.findByLabelText(/Remark/), { target: { value: 'Called customer' } });
  expect(screen.queryByText('View only: You do not have permission to add follow-ups.')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Save Follow-Up' }));

  await waitFor(() => expect(saveFollowUp).toHaveBeenCalledWith('42', 'Called customer', expect.any(String)));
});
