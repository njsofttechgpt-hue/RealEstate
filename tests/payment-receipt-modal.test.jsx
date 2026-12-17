// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import PaymentReceiptModal from '../src/components/PaymentReceiptModal.jsx';
import { setJwtToken } from '../src/services/sacchidanandApi.js';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  setJwtToken(null);
});

test('loads the authorized payment receipt and displays the shared receipt layout', async () => {
  const requests = [];
  const fetchMock = vi.fn(async (address, options = {}) => {
    requests.push({ address, options });
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ success: true, data: [{
        NRECEIPT_NO: 'R-100', TDATE: '2025-03-14', NAME_DTL: 'Alice Customer',
        AMT: '1250', PAY_BY: 'Cash', PROJECT_NAME: 'Example Project', PLOT_NO: 'A-1'
      }] })
    };
  });
  vi.stubGlobal('fetch', fetchMock);
  setJwtToken('test-token');
  const onClose = vi.fn();

  const { container } = render(<PaymentReceiptModal open cpCode="1" srno="87" companyName="Test Company" onClose={onClose} />);

  expect(await screen.findByText('R-100')).toBeTruthy();
  expect(container.querySelector('.rc-meta').textContent).toContain('14/03/2025');
  expect(container.querySelector('.rc-lines').textContent).toContain('Alice Customer');
  expect(screen.getByText('1,250.00')).toBeTruthy();
  expect(container.querySelector('.rc-invocation').textContent).toContain('Test Company');
  expect(container.querySelector('.rc-watermark').textContent).toBe('Test Company');
  expect(container.querySelector('.rc-logo').getAttribute('src')).toBe(`${window.location.origin}/sacchidanand/logo.png`);
  expect(container.querySelector('.rc-missing')?.textContent).not.toBe('Company logo not available');
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const request = new URL(requests[0].address, 'https://idcard.njsofttech.in');
  expect(request.pathname.endsWith('/ReactWebAPI/GetPaymentReceipt')).toBe(true);
  expect(request.searchParams.get('cpCode')).toBe('1');
  expect(request.searchParams.get('srno')).toBe('87');
  expect(requests[0].options.headers.Authorization).toMatch(/^Bearer\s+\S+$/);

  fireEvent.click(screen.getByLabelText('Close'));
  expect(onClose).toHaveBeenCalledTimes(1);
});
