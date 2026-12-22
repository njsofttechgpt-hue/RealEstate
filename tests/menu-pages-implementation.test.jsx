// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import BookingdetailsPage from '../src/pages/bookingdetails.jsx';
import AdduserPage from '../src/pages/adduser.jsx';
import EmipaidunpaiddetailsPage from '../src/pages/emipaidunpaiddetails.jsx';
import Followupdetails52Page from '../src/pages/followupdetails52.jsx';
import { approveBooking, getAddUserPageData, getAdminUserList, getBookingDetails, getEmiPaidUnpaidDetails, getFollowUpReportDetails, saveAdminUser } from '../src/services/sacchidanandApi.js';

vi.mock('../src/services/sacchidanandApi.js', () => ({
  approveBooking: vi.fn(), getAddUserPageData: vi.fn(), getAdminUserList: vi.fn(), getBookingDetails: vi.fn(),
  getEmiPaidUnpaidDetails: vi.fn(), getFollowUpReportDetails: vi.fn(), saveAdminUser: vi.fn()
}));

afterEach(() => { cleanup(); vi.clearAllMocks(); });
const company = code => ({ selected: { code, name: code === '0' ? 'All Companies' : 'Test Company' } });
const menu = id => [{ id, canView: 'Y', canEdit: 'Y', canDelete: 'Y' }];
const RouterPath = () => { const location = useLocation(); return <span data-testid="router-path">{location.pathname}{location.search}</span>; };

test('Booking Details searches, opens details and approves a pending booking', async () => {
  getBookingDetails.mockResolvedValue([{ BOOKINGID: 87, SRNOXT: 1, TTTIME: '18/12/2026', TBookingDate: '17/12/2026', Name: 'Ada Booking', Address: 'Market Road', ContactNo: '9876543210', ShopNo: 'A-1', Cost: '250000', FLAG: 'N' }]);
  approveBooking.mockResolvedValue({ success: true, message: 'Status updated successfully' });
  window.confirm = vi.fn(() => true);
  render(<BookingdetailsPage companySelection={company('1')} menuList={menu(50)} />);
  expect(await screen.findByText('Ada Booking')).toBeTruthy();
  expect(getBookingDetails).toHaveBeenCalledWith('1', '', 'N', expect.any(AbortSignal));
  fireEvent.click(screen.getByRole('button', { name: 'Details' }));
  fireEvent.change(screen.getByLabelText('Remark'), { target: { value: 'Documents verified' } });
  fireEvent.click(screen.getByRole('button', { name: 'Approve Booking' }));
  await waitFor(() => expect(approveBooking).toHaveBeenCalledWith('1', '87', 'Documents verified'));
  expect((await screen.findByText('Status updated successfully')).textContent).toContain('Status updated successfully');
});

test('Add User defaults to a password-safe list and creates a user in the modal without changing the route', async () => {
  getAdminUserList.mockResolvedValue([]);
  getAddUserPageData.mockResolvedValue({
    user: { ADCODE: '0', NAME: '', MOBILE_NO: '', USERNAME: '', TTYPE: 'ADMIN', TEMPF: 'N' },
    menus: [{ M_ID: 24, M_NAME: 'Dashboard', VIEW_CHECKED: 'checked', EDIT_CHECKED: '', DELETE_CHECKED: '' }, { M_ID: 50, M_NAME: 'Booking Details', VIEW_CHECKED: '', EDIT_CHECKED: '', DELETE_CHECKED: '' }],
    companies: [{ CPCODE: 1, NAME: 'JSR', FULL_NAME: 'Jai Sacchidanand Realities' }], selectedCompanies: ['1'], master: false
  });
  saveAdminUser.mockResolvedValue({ success: true, adcode: '200', message: 'User added successfully' });
  window.confirm = vi.fn(() => true);
  render(<MemoryRouter initialEntries={['/adduser']}><RouterPath /><AdduserPage companySelection={company('1')} menuList={menu(35)} /></MemoryRouter>);
  expect(await screen.findByRole('heading', { name: /User List/ })).toBeTruthy();
  expect(screen.getByTestId('router-path').textContent).toBe('/adduser');
  expect(screen.queryByText('must-not-render')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Add User' }));
  expect(await screen.findByText('Booking Details')).toBeTruthy();
  expect(screen.getByTestId('router-path').textContent).toBe('/adduser');
  expect(screen.getByLabelText('Full Name *').value).toBe('');
  expect(screen.getByLabelText('Username *').value).toBe('');
  expect(document.getElementById('view_24').checked).toBe(true);
  expect(document.getElementById('view_50').checked).toBe(false);
  expect(screen.getByLabelText('Password *').getAttribute('type')).toBe('password');
  fireEvent.change(screen.getByLabelText('Full Name *'), { target: { value: 'Alex Admin' } });
  fireEvent.change(screen.getByLabelText('Username *'), { target: { value: 'alexadmin' } });
  fireEvent.change(screen.getByLabelText('Password *'), { target: { value: 'safe-pass' } });
  screen.getByRole('option', { name: /JSR/ }).selected = true;
  fireEvent.change(screen.getByLabelText(/Company Permission/));
  fireEvent.click(screen.getByRole('button', { name: 'All View' }));
  fireEvent.click(screen.getAllByRole('button', { name: 'Add User' }).at(-1));
  await waitFor(() => expect(saveAdminUser).toHaveBeenCalled());
  const [cpCode, form] = saveAdminUser.mock.calls[0];
  expect(cpCode).toBe('1');
  expect(form.FULL_NAME).toBe('Alex Admin');
  expect(form.CPCODES).toEqual(['1']);
  expect(form.MENU_ID).toEqual(['24', '50']);
  expect(form.VIEW_50).toBe('on');
  expect((await screen.findByText('User added successfully')).textContent).toContain('User added successfully');
  await waitFor(() => expect(getAdminUserList).toHaveBeenCalledTimes(2));
});

test('Edit User fetches the selected ID, leaves password blank, and keeps the URL unchanged', async () => {
  getAdminUserList.mockResolvedValue([{ ADCODE: '209', REG_DATE: '01/01/2026', USERNAME: 'alex', NAME: 'Alex Admin', MOBILE_NO: '9876543210', TTYPE: 'ADMIN', SSTATUS: 'Active', MPWD: 'must-not-render' }]);
  getAddUserPageData.mockResolvedValue({
    user: { ADCODE: '209', NAME: 'Alex Admin', MOBILE_NO: '9876543210', USERNAME: 'alex', TTYPE: 'ADMIN', TEMPF: 'N', MPWD: 'must-not-render' },
    menus: [{ M_ID: 24, M_NAME: 'Dashboard', VIEW_CHECKED: 'checked' }, { M_ID: 50, M_NAME: 'Booking Details', VIEW_CHECKED: 'checked' }],
    companies: [{ CPCODE: 1, NAME: 'JSR', FULL_NAME: 'Jai Sacchidanand Realities' }], selectedCompanies: ['1'], master: false
  });
  render(<MemoryRouter initialEntries={['/adduser']}><RouterPath /><AdduserPage companySelection={company('1')} menuList={menu(35)} /></MemoryRouter>);
  expect(await screen.findByText('alex')).toBeTruthy();
  expect(screen.queryByText('must-not-render')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
  expect(await screen.findByRole('heading', { name: 'Update User' })).toBeTruthy();
  await waitFor(() => expect(getAddUserPageData).toHaveBeenCalledWith('1', '209', expect.any(AbortSignal)));
  expect(screen.getByLabelText('New Password (optional)').value).toBe('');
  expect(screen.getByLabelText('Full Name *').value).toBe('Alex Admin');
  expect(screen.getByTestId('router-path').textContent).toBe('/adduser');
  expect(screen.queryByRole('button', { name: 'Change Password' })).toBeNull();
  expect(screen.getByText('••••••••')).toBeTruthy();
  expect(screen.getByLabelText('New Password (optional)').type).toBe('password');
  fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
  expect(screen.getByLabelText('New Password (optional)').type).toBe('text');
  fireEvent.click(screen.getByRole('button', { name: 'Hide password' }));
  expect(screen.getByLabelText('New Password (optional)').type).toBe('password');
});

test('Add User loads the list without a selected company and keeps mutations disabled for All Companies', async () => {
  getAdminUserList.mockResolvedValue([{ ADCODE: '209', USERNAME: 'alex', NAME: 'Alex Admin', SSTATUS: 'Active' }]);
  render(<AdduserPage menuList={menu(35)} />);
  expect(await screen.findByText('alex')).toBeTruthy();
  expect(getAdminUserList).toHaveBeenCalledWith(expect.any(AbortSignal));
  expect(screen.getByRole('button', { name: 'Add User' }).disabled).toBe(true);
  expect(screen.getByRole('button', { name: 'Edit' }).disabled).toBe(true);
});

test('Add User list supports column sorting, search, and report-style pagination', async () => {
  getAdminUserList.mockResolvedValue(Array.from({ length: 12 }, (_, index) => ({ ADCODE: String(index + 1), REG_DATE: '01/01/2026', USERNAME: `user-${String(index).padStart(2, '0')}`, NAME: `Admin ${index}`, SSTATUS: 'Active' })));
  render(<AdduserPage companySelection={company('1')} menuList={menu(35)} />);
  expect(await screen.findByText('user-00')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /Username/ }));
  expect(screen.getByText('Showing 1–10 of 12 entries')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  expect(screen.getByText('user-10')).toBeTruthy();
  expect(screen.queryByText('user-00')).toBeNull();
  fireEvent.change(screen.getByLabelText('Search users table'), { target: { value: 'user-11' } });
  expect(screen.getByText('Showing 1–1 of 1 entries (filtered from 12)')).toBeTruthy();
  expect(screen.getByText('user-11')).toBeTruthy();
});

test('Add User modal cannot be dismissed while its save request is pending', async () => {
  getAdminUserList.mockResolvedValue([]);
  getAddUserPageData.mockResolvedValue({
    user: { ADCODE: '0' },
    menus: [{ M_ID: 24, M_NAME: 'Dashboard', VIEW_CHECKED: 'checked' }],
    companies: [{ CPCODE: 1, NAME: 'JSR', FULL_NAME: 'Jai Sacchidanand Realities' }], selectedCompanies: ['1'], master: false
  });
  let finishSave;
  saveAdminUser.mockImplementation(() => new Promise(resolve => { finishSave = resolve; }));
  window.confirm = vi.fn(() => true);
  render(<AdduserPage companySelection={company('1')} menuList={menu(35)} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Add User' }));
  await screen.findByLabelText('Full Name *');
  fireEvent.change(screen.getByLabelText('Full Name *'), { target: { value: 'Alex Admin' } });
  fireEvent.change(screen.getByLabelText('Username *'), { target: { value: 'alexadmin' } });
  fireEvent.change(screen.getByLabelText('Password *'), { target: { value: 'safe-pass' } });
  screen.getByRole('option', { name: /JSR/ }).selected = true;
  fireEvent.change(screen.getByLabelText(/Company Permission/));
  fireEvent.click(screen.getAllByRole('button', { name: 'Add User' }).at(-1));
  expect(await screen.findByRole('button', { name: 'Saving…' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Cancel' }).disabled).toBe(true);
  expect(screen.getByRole('button', { name: 'Close' }).disabled).toBe(true);
  fireEvent.keyDown(document, { key: 'Escape' });
  fireEvent.mouseDown(screen.getByRole('dialog'));
  expect(screen.getByRole('dialog')).toBeTruthy();
  finishSave({ success: true, message: 'User added successfully' });
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

test('EMI Paid/Unpaid Details loads all-company rows and filters by EMI count', async () => {
  getEmiPaidUnpaidDetails.mockResolvedValue([{ SRNOXT: 1, BOOKING_DATE: '01/12/2026', NAME_DTL: 'Mira Customer', MOBILE_NO: '9876543210', PLOT_NO: 'A-1 [12]', EXECTIVE: 'Alex Executive', AGGREMENT_AMT: 500000, DOWN_PAYMENT: 100000, EMI: 10000, EMI_COUNT: 3, REMANING_EMI: 27 }]);
  render(<EmipaidunpaiddetailsPage companySelection={company('0')} menuList={menu(36)} />);
  expect(await screen.findByText('Mira Customer')).toBeTruthy();
  expect(getEmiPaidUnpaidDetails).toHaveBeenCalledWith('0', '0', expect.any(AbortSignal));
  fireEvent.change(screen.getByLabelText('Select EMI Pay'), { target: { value: '3' } });
  fireEvent.click(screen.getByRole('button', { name: 'Search' }));
  await waitFor(() => expect(getEmiPaidUnpaidDetails).toHaveBeenLastCalledWith('0', '3', undefined));
  expect(screen.getByText('3/27')).toBeTruthy();
  expect(screen.getByText('1,00,000')).toBeTruthy();
});

test('Followup Details filters and renders the report using the selected company', async () => {
  getFollowUpReportDetails.mockResolvedValue([{ SRNOXT: 9, TDATE: '18/12/2026', ADMIN_NAME: 'Alex Admin', CUST_DETAILS: 'Mira Customer', MOBILE_NO: '9876543210', PLOT_DETAILS: 'A-1 / North Project', REMARK: 'Call tomorrow' }]);
  render(<Followupdetails52Page companySelection={company('2')} menuList={menu(52)} />);
  expect(await screen.findByText('Call tomorrow')).toBeTruthy();
  expect(getFollowUpReportDetails).toHaveBeenCalledWith('2', '', '', expect.any(AbortSignal));
  fireEvent.change(screen.getByLabelText(/Search \(Plot No/), { target: { value: 'Mira' } });
  fireEvent.click(screen.getByRole('button', { name: 'Search' }));
  await waitFor(() => expect(getFollowUpReportDetails).toHaveBeenLastCalledWith('2', '', 'Mira', undefined));
  expect(screen.getByText('Mira Customer')).toBeTruthy();
});
