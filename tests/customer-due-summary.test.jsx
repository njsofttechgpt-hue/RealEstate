// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import CustomerDueSummaryPage from '../src/pages/customerduesummary.jsx';
import { getCustomerDueSummary, getCustomerDueSummaryPageData, sendCustomerDueReminder } from '../src/services/sacchidanandApi.js';

vi.mock('../src/services/sacchidanandApi.js', () => ({
  getCustomerDueSummary: vi.fn(),
  getCustomerDueSummaryPageData: vi.fn(),
  sendCustomerDueReminder: vi.fn()
}));

afterEach(() => { cleanup(); vi.clearAllMocks(); vi.restoreAllMocks(); });

const companySelection = { selected: { code: '8', name: 'Selected Company' } };
const menuList = [{ id: 48, canView: 'Y' }];
const rows = [
  { SRNO: 41, CUST_DETAILS: 'Customer Alpha', PLOT_DETAILS: 'A-1', TTYPE: 'RL', AREA_SQ_FT: 100, EMI_AMOUNT: 500, TOTAL_COST: 1000, PAID_AMOUNT: 800, BALANCE_AMOUNT: 200, DOWN_PAYMENT: 300, EMI_DUE_MONTH: 1, EMI_AMOUNT_DUE: 200, EMI_COUNT: 3, PAMOUNT: 600, MOBILE_NO: '9876543210', MEMB_NAME: 'Agent One', EMI_DATE: '2026-12-17' },
  { SRNO: 42, CUST_DETAILS: 'Customer Beta', PLOT_DETAILS: 'B-2', TTYPE: '', AREA_SQ_FT: 120, EMI_AMOUNT: 0, TOTAL_COST: 1500, PAID_AMOUNT: 1500, BALANCE_AMOUNT: 0, DOWN_PAYMENT: 500, EMI_DUE_MONTH: 0, EMI_AMOUNT_DUE: 0, EMI_COUNT: 5, PAMOUNT: 1000, MOBILE_NO: '9876543211', MEMB_NAME: 'Agent Two', EMI_DATE: '2026-12-16' }
];

function setup() {
  getCustomerDueSummaryPageData.mockResolvedValue({
    projects: [{ PROJECT_CODE: 12, NAME: 'Project A' }],
    executives: [{ MEMB_CODE: 7, USERDTL: 'Agent One' }],
    companyDetails: [{ FULL_NAME: 'Selected Company Full Name', Address: 'Selected Company Address' }]
  });
  getCustomerDueSummary.mockResolvedValue({
    projectName: 'Project A',
    rows,
    companyName: 'Selected Company Full Name',
    companyAddress: 'Selected Company Address'
  });
  render(<CustomerDueSummaryPage companySelection={companySelection} menuList={menuList} />);
}

test('loads the MVC fields, filters rows and recalculates visible totals without renumbering', async () => {
  setup();
  await screen.findByText('Project');
  fireEvent.click(screen.getByRole('button', { name: 'Search', exact: true }));

  expect(await screen.findByText('Customer Alpha')).toBeTruthy();
  expect(screen.getByText('Customer Beta')).toBeTruthy();
  expect(screen.getByText('Selected Company Full Name · Selected Company Address')).toBeTruthy();
  expect(getCustomerDueSummary).toHaveBeenCalledWith('8', '0', '0');
  ['Sr.', 'Name', 'Plot No.', 'TTYPE', 'Area (Sq.Ft.)', 'EMI Amt', 'Cost', 'Paid Amt', 'Balance', 'DP/Paid', 'No.EMI(Due)', 'BE EMI(Due)', 'No.EMI(Paid)', 'EMI(Paid)', 'Contact No.', 'Agent', 'EMI Date'].forEach(label => {
    expect(screen.getByRole('columnheader', { name: label, exact: true })).toBeTruthy();
  });

  fireEvent.click(screen.getByRole('button', { name: /Not Pending/ }));
  expect(screen.queryByText('Customer Alpha')).toBeNull();
  expect(screen.getByText('Customer Beta')).toBeTruthy();
  expect(document.querySelector('.cds-table tbody tr td:first-child').textContent).toBe('2');
  expect(document.querySelector('.sum-total-cost').textContent).toBe('1500');
  expect(document.querySelector('.sum-due-amount').textContent).toBe('0');
});

test('sends an individual reminder through the permission-scoped API', async () => {
  setup();
  getCustomerDueSummary.mockResolvedValue({ projectName: 'Project A', rows, companyName: '', companyAddress: '' });
  sendCustomerDueReminder.mockResolvedValue({ ResponseCode: 101, ResponseStatus: 'success', ResponseMessage: 'Reminder sent.' });
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  vi.spyOn(window, 'alert').mockImplementation(() => {});

  await screen.findByText('Project');
  fireEvent.click(screen.getByRole('button', { name: 'Search', exact: true }));
  await screen.findByText('Customer Alpha');
  fireEvent.click(screen.getByRole('button', { name: 'Send EMI reminder to Customer Alpha' }));

  await waitFor(() => expect(sendCustomerDueReminder).toHaveBeenCalledWith('8', '41', '0'));
  expect(window.alert).toHaveBeenCalledWith('Reminder sent.');
});

test('loads All Companies as a read-only report', async () => {
  getCustomerDueSummaryPageData.mockResolvedValue({
    projects: [{ PROJECT_CODE: 12, NAME: 'Project A' }],
    executives: [{ MEMB_CODE: 7, USERDTL: 'Agent One' }],
    companyDetails: [{ FULL_NAME: 'All Companies', Address: '' }]
  });
  getCustomerDueSummary.mockResolvedValue({ projectName: 'Project A', rows, companyName: 'All Companies', companyAddress: '' });
  render(<CustomerDueSummaryPage
    companySelection={{ selected: { code: '0', name: 'All Companies' } }}
    menuList={[{ id: 48, canView: 'Y', canEdit: 'Y' }]}
  />);

  await screen.findByText('Project');
  fireEvent.click(screen.getByRole('button', { name: 'Search', exact: true }));
  expect(await screen.findByText('Customer Alpha')).toBeTruthy();
  expect(getCustomerDueSummary).toHaveBeenCalledWith('0', '0', '0');
  expect(screen.queryByRole('button', { name: 'Send SMS' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Send EMI reminder to Customer Alpha' })).toBeNull();
});
