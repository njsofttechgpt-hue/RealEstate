// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { TransactionSavedDialog } from '../src/pages/transaction.jsx';
import { showLoadingToast, showToast, ToastNotifications } from '../src/components/ToastNotifications.jsx';
import { sendTransactionSms } from '../src/services/sacchidanandApi.js';

vi.mock('../src/services/sacchidanandApi.js', () => ({ sendTransactionSms: vi.fn() }));

beforeEach(() => {
  vi.clearAllMocks();
  if (!window.matchMedia) {
    window.matchMedia = vi.fn().mockReturnValue({ matches: false, addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn() });
  }
  if (!HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute('open', ''); };
    HTMLDialogElement.prototype.close = function close() { this.removeAttribute('open'); };
  }
});

afterEach(cleanup);

describe('Transaction payment SMS', () => {
  test('renders shared toasts within an open native dialog', async () => {
    const dialog = document.createElement('dialog');
    document.body.appendChild(dialog);
    dialog.showModal();
    try {
      render(<MemoryRouter><ToastNotifications /></MemoryRouter>);
      showToast('error', 'Project request failed.');
      const message = await screen.findByText('Project request failed.');
      expect(message.closest('dialog')).toBe(dialog);
    } finally {
      dialog.remove();
    }
  });

  test('offers SMS for the saved receipt and shows loading then result toasts', async () => {
    let finishSms;
    sendTransactionSms.mockImplementation(() => new Promise(resolve => { finishSms = resolve; }));
    const savedTransaction = { message: 'Transaction added successfully', srno: '88' };
    const onSendSms = vi.fn(data => {
      const closeLoading = showLoadingToast('Sending SMS...', 'top-right');
      sendTransactionSms('1', data.srno).then(result => {
        closeLoading();
        showToast('success', result.message, 'top-right');
      });
    });
    render(<MemoryRouter>
      <TransactionSavedDialog data={savedTransaction} onClose={vi.fn()} onSendSms={onSendSms} />
      <ToastNotifications />
    </MemoryRouter>);

    fireEvent.click(screen.getByRole('button', { name: 'Send SMS?' }));
    expect(onSendSms).toHaveBeenCalledWith(savedTransaction);
    expect(sendTransactionSms).toHaveBeenCalledWith('1', '88');
    expect(await screen.findByText('Sending SMS...')).toBeTruthy();

    finishSms({ success: true, message: 'SMS sent successfully to 9876543210.' });
    expect(await screen.findByText('SMS sent successfully to 9876543210.')).toBeTruthy();
    expect(screen.getByText('SMS sent successfully to 9876543210.').closest('.app-toast')?.classList.contains('app-toast-success')).toBe(true);
  });
});
