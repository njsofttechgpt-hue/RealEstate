// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import FollowupdetailsPage from '../src/pages/followupdetails.jsx';
import { getFollowUpDetails, getFollowUpPageData, getFollowUpRows, saveFollowUp } from '../src/services/sacchidanandApi.js';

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
  vi.clearAllMocks();
});

test('loads follow-ups, shows customer history, and refreshes after saving a remark', async () => {
  const row = { SRNO: 87, PURCHASE_CODE: '1', CUST_DTL: 'Alice Customer', MOBILE_NO: '9876543210', OPTION_CONTACT_NO: '1112223333', PLOT_NO: 'A-1', FOLLOW_DATE: '2026-12-15', TOTAL_COST: 5000, TOTAL_PAID: 1000, BALANCE: 4000, REMARK: 'Call again' };
  getFollowUpPageData.mockResolvedValue({ statuses: [{ SRNO: 1, NAME: 'Agreement' }], projects: [{ PROJECT_CODE: 24, NAME: 'North Project' }] });
  getFollowUpRows.mockResolvedValue([row]);
  getFollowUpDetails.mockResolvedValue({
    details: [{ CUST_DETAILS: 'Alice Customer', ADDR: 'Main Road', MOBILE_NO: '9876543210', OPTION_CONTACT_NO: '1112223333', PROJECT_NAME: 'North Project', PLOT_NO: 'A-1', RATE_AREA_SQ_FT: '500 * 10' }],
    transactions: [{ SRNO: 901, SRNOXT: 1, SHOW_DATE: '2026-12-01', REMARK: 'Payment', RECEIPT_NO: 'R-20', CR: 1000, BALANCE: 4000 }],
    followUps: [{ TDATE: '2026-12-15', REMARK: 'Call again' }]
  });
  saveFollowUp.mockResolvedValue({ success: true, message: 'Remark updated successfully' });
  window.confirm = vi.fn(() => true);

  render(<FollowupdetailsPage companySelection={{ selected: { code: '1', name: 'Test Company' } }} menuList={[{ id: 55, canView: 'Y', canEdit: 'Y' }]} />);

  expect(await screen.findByText('Alice Customer')).toBeTruthy();
  expect(getFollowUpRows).toHaveBeenCalledWith('1', '0', '0', 'Today', expect.any(AbortSignal));
  fireEvent.click(screen.getByRole('button', { name: /Show/ }));
  expect(await screen.findByText('Main Road')).toBeTruthy();
  expect(screen.getAllByText('Call again')).toHaveLength(2);
  expect(screen.getByText('R-20')).toBeTruthy();

  fireEvent.change(screen.getByLabelText(/Remark/), { target: { value: 'Visit customer' } });
  fireEvent.change(document.getElementById('fu-date-text'), { target: { value: '15/12/2026' } });
  fireEvent.click(screen.getByRole('button', { name: /Submit Follow-Up/ }));

  await waitFor(() => expect(saveFollowUp).toHaveBeenCalledWith('1', '87', 'Visit customer', '2026-12-15'));
  expect((await screen.findByRole('status')).textContent).toContain('Remark updated successfully');
  expect(getFollowUpRows).toHaveBeenCalledTimes(2);
  expect(getFollowUpDetails).toHaveBeenCalledTimes(2);
});
