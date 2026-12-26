// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import TransactionPage from '../src/pages/transaction.jsx';
import { getTransactionDetails, getTransactionPageData, saveTransaction } from '../src/services/sacchidanandApi.js';

vi.mock('../src/services/pagePermission.js', () => ({
  getPagePermission: () => ({ canView: true, canEdit: true, canDelete: true }),
}));
vi.mock('../src/services/sacchidanandApi.js', () => ({
  getTransactionPageData: vi.fn(),
  getTransactionDetails: vi.fn(),
  saveTransaction: vi.fn(),
  deleteTransaction: vi.fn(),
  sendTransactionSms: vi.fn(),
}));
vi.mock('../src/components/ToastNotifications.jsx', () => ({
  showToast: vi.fn(),
  showLoadingToast: vi.fn(() => vi.fn()),
}));
vi.mock('../src/utils/confirmation.js', () => ({
  confirmAction: vi.fn(),
  showLoadingAlert: vi.fn(() => vi.fn()),
}));

afterEach(() => cleanup());

test('editing a transaction keeps the selected customer SRNO separate from the transaction row SRNO', async () => {
  const transaction = {
    SRNO: '901',
    SRNOXT: '1',
    TDATE: '2026-12-01',
    TTYPE: 'EMI',
    NARRATION: 'Monthly installment',
    REMARK: 'December payment',
    DR: '0',
    CR: '10000',
    BALANCE: '10000',
    RECEIPT_NO: 'R-901',
    PAY_BY: 'Bank',
    CHEQUE_DATE: '2026-12-01',
    CHQ_BANK: 'SBI',
    UTR_NO: 'UTR-901',
  };
  getTransactionPageData.mockResolvedValue({
    customers: [{ SRNO: '101', CUST_CODE: 'C1', CUST_DETAILS: 'Alice Customer', PLOT_SRNO: '501' }],
    executives: [],
    franchises: [],
    payByBanks: [],
  });
  getTransactionDetails.mockResolvedValue({
    plot: [{ COMMISSION: '5', PLOT_NO: 'A-1', PROJECT_DTL: 'Project A' }],
    emi: [],
    transactions: [transaction],
  });
  saveTransaction.mockResolvedValue({ success: true, message: 'Transaction updated successfully' });

  if (!HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute('open', ''); };
    HTMLDialogElement.prototype.close = function close() { this.removeAttribute('open'); };
  }

  render(<TransactionPage companySelection={{ selected: { code: '1', name: 'Test Company' } }} menuList={[]} />);
  fireEvent.click(await screen.findByRole('button', { name: /Select Customer/ }));
  fireEvent.click(within(await screen.findByRole('group', { name: 'Choose Customer' })).getByRole('button', { name: /Alice Customer/ }));
  await screen.findByText('Monthly installment');

  fireEvent.click(screen.getByRole('button', { name: 'Edit Transaction' }));
  fireEvent.click(within(await screen.findByRole('dialog', { name: 'Edit Transaction' })).getByRole('button', { name: 'Edit transaction 1' }));
  fireEvent.click(screen.getByRole('button', { name: 'Update' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Yes, Update' }));

  await waitFor(() => expect(saveTransaction).toHaveBeenCalledTimes(1));
  expect(saveTransaction.mock.calls[0][0]).toMatchObject({
    SRNO: '901',
    SOLD_SRNO: '101',
    CUST_CODE: 'C1',
    PLOT_SRNO: '501',
  });
});
