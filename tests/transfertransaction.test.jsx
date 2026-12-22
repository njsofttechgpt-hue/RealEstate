// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import toast from 'react-hot-toast';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import TransferTransactionPage from '../src/pages/transfertransaction.jsx';
import { getTransactionDetails, getTransactionPageData, transferTransactions } from '../src/services/sacchidanandApi.js';
import { showToast, ToastNotifications } from '../src/components/ToastNotifications.jsx';

vi.mock('../src/services/sacchidanandApi.js', () => ({
  getTransactionDetails: vi.fn(),
  getTransactionPageData: vi.fn(),
  transferTransactions: vi.fn(),
}));
vi.mock('../src/services/pagePermission.js', () => ({
  getPagePermission: () => ({ canView: true, canEdit: true, canDelete: false }),
}));
const pageProps = {
  companySelection: { selected: { code: '1', name: 'Test Company' } },
  menuList: [],
};

afterEach(() => {
  cleanup();
  toast.remove();
});

beforeEach(() => {
  toast.remove();
  vi.clearAllMocks();
  if (!window.matchMedia) {
    window.matchMedia = vi.fn().mockImplementation(media => ({
      matches: false,
      media,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
  }
  if (!HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute('open', ''); };
    HTMLDialogElement.prototype.close = function close() { this.removeAttribute('open'); };
  }
  transferTransactions.mockResolvedValue({ success: true, message: 'Transfer completed.' });
  getTransactionPageData.mockResolvedValue({ customers: [
    { SRNO: '101', CUST_CODE: 'C1', CUST_DETAILS: 'Alice Customer', PLOT_NO: 'A-1' },
    { SRNO: '202', CUST_CODE: 'C2', CUST_DETAILS: 'Bob Customer', PLOT_NO: 'B-2' },
  ] });
  getTransactionDetails.mockImplementation((cpCode, type, srno) => Promise.resolve({
    plot: [{ COMMISSION: '5', PLOT_NO: srno === '101' ? 'A-1' : 'B-2', PROJECT_DTL: 'Project A', COMPANY_DTL: 'Test Company' }],
    emi: [{ EMI_AMT: '8000', TOTAL_COST: '600000', TOTAL_PAID: '120000', DOWN_PAYMENT: '120000', EMI_DUE_MONTH: '3', EMI_AMOUNT_DUE: '24000', NEXT_EMI_DATE: '21/01/2027' }],
    transactions: [{ SRNO: srno, SRNOXT: '1', SHOW_DATE: '21/12/2026', REMARK: 'Booking payment', RECEIPT_NO: 'R-1', NARRATION: 'Paid', DR: '0', CR: '120000', BALANCE: '480000' }],
  }));
});

function renderPage() {
  return render(<MemoryRouter initialEntries={['/transfertransaction']}><>
    <TransferTransactionPage {...pageProps} />
    <ToastNotifications />
    <Link to="/next-page">Next page</Link>
    <Routes>
      <Route path="/transfertransaction" element={null} />
      <Route path="/next-page" element={<span>Next page content</span>} />
    </Routes>
  </></MemoryRouter>);
}

describe('Transfer Transaction page', () => {
  test('loads source and destination customer details and submits a confirmed transfer', async () => {
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Select Customer/ }));
    fireEvent.click(within(await screen.findByRole('listbox', { name: 'Select Customer' })).getByRole('option', { name: /Alice Customer/ }));
    fireEvent.click(screen.getByRole('button', { name: /Transfer To Customer/ }));
    fireEvent.click(within(await screen.findByRole('listbox', { name: 'Transfer To Customer' })).getByRole('option', { name: /Bob Customer/ }));

    expect(await screen.findByText('Booking payment')).toBeTruthy();
    expect(getTransactionDetails).toHaveBeenCalledWith('1', 'Customer', '101', expect.any(AbortSignal));
    expect(getTransactionDetails).toHaveBeenCalledWith('1', 'Customer', '202', expect.any(AbortSignal));
    const submit = screen.getByRole('button', { name: 'Transfer' });
    await waitFor(() => expect(submit.disabled).toBe(false));
    fireEvent.click(submit);
    fireEvent.click(screen.getByRole('button', { name: 'Yes, Transfer' }));

    await waitFor(() => expect(transferTransactions).toHaveBeenCalledWith('1', '101', '202'));
    expect(await screen.findByText('Transfer completed.')).toBeTruthy();
    expect(document.querySelector('.tx-page .alert')).toBeNull();
    const dismiss = screen.getByRole('button', { name: 'Dismiss notification' });
    expect(dismiss.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 16 16');
    fireEvent.click(dismiss);
    await waitFor(() => expect(screen.queryByText('Transfer completed.')).toBeNull());
  });

  test('shows transfer failures as a toast instead of an inline alert', async () => {
    transferTransactions.mockRejectedValueOnce(new Error('Transactions could not be transferred.'));
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Select Customer/ }));
    fireEvent.click(within(await screen.findByRole('listbox', { name: 'Select Customer' })).getByRole('option', { name: /Alice Customer/ }));
    fireEvent.click(screen.getByRole('button', { name: /Transfer To Customer/ }));
    fireEvent.click(within(await screen.findByRole('listbox', { name: 'Transfer To Customer' })).getByRole('option', { name: /Bob Customer/ }));
    await screen.findByText('Booking payment');
    fireEvent.click(screen.getByRole('button', { name: 'Transfer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes, Transfer' }));

    expect(await screen.findByText('Transactions could not be transferred.')).toBeTruthy();
    expect(screen.getByRole('alert').classList.contains('app-toast-warning')).toBe(true);
    expect(document.querySelector('.tx-page .alert')).toBeNull();
  });

  test('dismisses old toasts when navigating to another page', async () => {
    renderPage();
    showToast('success', 'Page-scoped notification');
    expect(await screen.findByText('Page-scoped notification')).toBeTruthy();
    fireEvent.click(screen.getByRole('link', { name: 'Next page' }));
    expect(await screen.findByText('Next page content')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Page-scoped notification')).toBeNull());
  });

  test('rejects selecting the same customer for both sides', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Select Customer/ }));
    fireEvent.click(within(await screen.findByRole('listbox', { name: 'Select Customer' })).getByRole('option', { name: /Alice Customer/ }));
    fireEvent.click(screen.getByRole('button', { name: /Transfer To Customer/ }));

    const sourceOption = within(await screen.findByRole('listbox', { name: 'Transfer To Customer' })).getByRole('option', { name: /Alice Customer/ });
    expect(sourceOption.disabled).toBe(true);
    expect(transferTransactions).not.toHaveBeenCalled();
  });
});
