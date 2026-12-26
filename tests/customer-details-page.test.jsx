// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import CustomerdetailsPage from '../src/pages/customerdetails.jsx';
import { getCustomerCreationPageData, getCustomerDetailsReport } from '../src/services/sacchidanandApi.js';

vi.mock('../src/services/sacchidanandApi.js', () => ({
  getCustomerDetailsReport: vi.fn(),
  getCustomerCreationPageData: vi.fn(),
  getCustomerCreationCustomer: vi.fn(),
  checkCustomerCreationMobile: vi.fn(),
  saveCustomerCreationCustomer: vi.fn()
}));

vi.mock('../src/pages/customerentrymodify.jsx', () => ({
  CustomerDetailsModal: () => null
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

test('Customer Details uses the login menu name as its page heading', async () => {
  getCustomerDetailsReport.mockResolvedValue([]);

  render(<CustomerdetailsPage
    companySelection={{ selected: { code: '1', name: 'Test Company' } }}
    menuList={[{ id: 15, name: 'Customer Detail Records', canView: 'Y', canEdit: 'N' }]}
  />);

  expect(await screen.findByRole('heading', { name: 'Customer Detail Records' })).toBeTruthy();
  expect(screen.getByText('Review customer registration records and details.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Refresh' })).toBeTruthy();
});

test('Customer Details Add Customer opens and closes from the cross button', async () => {
  getCustomerDetailsReport.mockResolvedValue([]);
  getCustomerCreationPageData.mockResolvedValue({ titles: [], occupations: [] });

  render(<CustomerdetailsPage
    companySelection={{ selected: { code: '1', name: 'Test Company' } }}
    menuList={[{ id: 15, name: 'Customer Details', canView: 'Y', canEdit: 'Y' }]}
  />);

  fireEvent.click(await screen.findByRole('button', { name: 'Add Customer' }));
  expect(await screen.findByRole('dialog', { name: 'Add Customer Details' })).toBeTruthy();
  fireEvent.click(screen.getByLabelText('Close'));
  expect(screen.queryByRole('dialog', { name: 'Add Customer Details' })).toBeNull();
});
