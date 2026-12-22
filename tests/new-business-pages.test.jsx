// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import LastmonthduePage from '../src/pages/lastmonthdue.jsx';
import CreateeventPage from '../src/pages/createevent.jsx';
import EventuserslistPage from '../src/pages/eventuserslist.jsx';
import CreateenquiryPage from '../src/pages/createenquiry.jsx';
import ReportTable from '../src/components/ReportTable.jsx';
import { getEnquiryList, getEventManagementData, getEventRegistrationReport, getLastMonthDuePageData, getLastMonthDueReport, saveEnquiry, saveEvent, updateEventRegistrationStatus } from '../src/services/sacchidanandApi.js';

vi.mock('../src/services/sacchidanandApi.js', () => ({
  getEnquiryList: vi.fn(), saveEnquiry: vi.fn(), getEventManagementData: vi.fn(), saveEvent: vi.fn(),
  getEventRegistrationReport: vi.fn(), updateEventRegistrationStatus: vi.fn(),
  getLastMonthDuePageData: vi.fn(), getLastMonthDueReport: vi.fn(), vite_url: 'https://example.test'
}));

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.clearAllMocks(); });
const company = { selected: { code: '1', name: 'Test Co', FULL_NAME: 'Test Company Ltd' } };
const menu = id => [{ id, canView: 'Y', canEdit: 'Y' }];

 test('loads and searches Last Month Due with sortable branded report output', async () => {
  getLastMonthDuePageData.mockResolvedValue({ executives: [{ MEMB_CODE: 12, USERDTL: 'Alex Agent' }] });
  getLastMonthDueReport.mockResolvedValue({ projectName: 'North Project', companyName: 'Test Company Ltd', rows: [{ SRNOXT: 1, CUST_DETAILS: 'A Customer', PLOT_DETAILS: 'A-1', EMI_AMOUNT: 1000, LAST_MONTH_PAID_EMI: 0, MOBILE_NO: '9876543210' }] });
  render(<LastmonthduePage companySelection={company} menuList={menu(49)}/>);

  fireEvent.change(await screen.findByLabelText('Executive'), { target: { value: '12' } });
  fireEvent.click(screen.getByRole('button', { name: /Search/ }));
  expect(await screen.findByText('A Customer')).toBeTruthy();
  expect(getLastMonthDueReport).toHaveBeenCalledWith('1', '12', expect.any(String), expect.any(String));
  expect(screen.getByText('Test Company Ltd')).toBeTruthy();
  expect(screen.getByText('Not Paid').parentElement.textContent).toContain('1');
});

test('Create Event opens the Create Event modal from the add button', async () => {
  getEventManagementData.mockResolvedValue([]);
  render(<CreateeventPage companySelection={company} menuList={menu(44)}/>);
  fireEvent.click(await screen.findByRole('button', { name: /Add Event/ }));
  expect(screen.getByRole('dialog', { name: 'Create Event' })).toBeTruthy();
  expect(screen.getByLabelText('Event Heading *')).toBeTruthy();
});

test('Event Users List shows Add Event modal, event filters, and status actions', async () => {
  getEventManagementData.mockResolvedValue([{ SRNO: 9, NAME: 'Annual Meeting', FLAG: 'Y' }]);
  getEventRegistrationReport.mockResolvedValue([{ SRNO: 19, SRNOXT: 1, NAME: 'Jamie User', MOBILE_NO: '9876543210', EVENT_DTL: 'Annual Meeting', FLAG: 'N', SSTATUS: 'Pending' }]);
  updateEventRegistrationStatus.mockResolvedValue({ success: true, message: 'Registration confirmed successfully.' });
  window.confirm = vi.fn(() => true);
  render(<EventuserslistPage companySelection={company} menuList={[{ id: 45, canView: 'Y', canEdit: 'Y' }, { id: 44, canView: 'Y', canEdit: 'Y' }]}/>);

  expect(await screen.findByText('Jamie User')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
  await waitFor(() => expect(updateEventRegistrationStatus).toHaveBeenCalledWith('1', '19', 'Y'));
  fireEvent.click(screen.getByRole('button', { name: /Add Event/ }));
  expect(screen.getByRole('dialog', { name: 'Create Event' })).toBeTruthy();
  expect(getEventRegistrationReport).toHaveBeenCalledWith('1', '0', 'N');
});

test('report copy, CSV, and print repeat the selected company name three times', async () => {
  const previousClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
  const previousCreateObjectURL = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
  const clipboard = { writeText: vi.fn().mockResolvedValue() };
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: clipboard });
  let exportedBlob;
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: blob => { exportedBlob = blob; return 'blob:report'; } });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  const printWindow = { document: { write: vi.fn(), close: vi.fn() }, focus: vi.fn(), print: vi.fn() };
  vi.spyOn(window, 'open').mockReturnValue(printWindow);
  try {
    render(<ReportTable title="Report" rows={[{ name: 'A' }]} columns={[{ label: 'Name', key: 'name' }]} companyName="Test Company Ltd"/>);
    fireEvent.click(screen.getByRole('button', { name: /Copy/ }));
    await waitFor(() => expect(clipboard.writeText).toHaveBeenCalledTimes(1));
    expect(clipboard.writeText.mock.calls[0][0].split('\n').slice(0, 3)).toEqual(Array(3).fill('Test Company Ltd'));

    fireEvent.click(screen.getByRole('button', { name: /CSV/ }));
    await waitFor(() => expect(exportedBlob).toBeTruthy());
    const csv = await new Promise(resolve => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).replace(/^\uFEFF/, '')); reader.readAsText(exportedBlob); });
    expect(csv.split('\r\n').slice(0, 3)).toEqual(Array(3).fill('"Test Company Ltd"'));

    fireEvent.click(screen.getByRole('button', { name: /Print/ }));
    const html = printWindow.document.write.mock.calls[0][0];
    expect(html.split('<span>Test Company Ltd').length - 1).toBe(3);
  } finally {
    if (previousClipboard) Object.defineProperty(navigator, 'clipboard', previousClipboard);
    else delete navigator.clipboard;
    if (previousCreateObjectURL) Object.defineProperty(URL, 'createObjectURL', previousCreateObjectURL);
    else delete URL.createObjectURL;
  }
});

 test('Create Enquiry validates and saves the enquiry then reloads the report', async () => {
  getEnquiryList.mockResolvedValue([{ SRNOXT: 1, NAME: 'Existing Person', MOBILE_NO: '9876543210' }]);
  saveEnquiry.mockResolvedValue({ success: true, message: 'Enquiry added successfully.' });
  window.confirm = vi.fn(() => true);
  render(<CreateenquiryPage companySelection={company} menuList={menu(39)}/>);

  expect(await screen.findByText('Existing Person')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Name *'), { target: { value: 'New Person' } });
  fireEvent.change(screen.getByLabelText('Mobile No. *'), { target: { value: '1234567890' } });
  fireEvent.click(screen.getByRole('button', { name: 'Add Enquiry' }));
  await waitFor(() => expect(saveEnquiry).toHaveBeenCalledWith({ cpCode: '1', name: 'New Person', mobile: '1234567890', email: '', occupation: '', purpose: '', budget: '', interested: '' }));
  expect(await screen.findByRole('status')).toBeTruthy();
  expect(getEnquiryList).toHaveBeenCalledTimes(2);
});
