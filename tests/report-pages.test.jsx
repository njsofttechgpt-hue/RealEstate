// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import AgreementuploaddetailsPage from '../src/pages/agreementuploaddetails.jsx';
import UploaddocumentPage from '../src/pages/uploaddocument.jsx';
import BookingpaymentstatusPage from '../src/pages/bookingpaymentstatus.jsx';
import {
  getAgreementUploadDetails, getAgreementUploadImages, getAgreementUploadPreview,
  getUploadDocumentPageData, getUploadDocumentReport, saveUploadDocument,
  getBookingPaymentStatusPageData
} from '../src/services/sacchidanandApi.js';

vi.mock('../src/services/sacchidanandApi.js', () => ({
  deleteAgreementUploadImage: vi.fn(), getAgreementUploadDetails: vi.fn(), getAgreementUploadImages: vi.fn(),
  getAgreementUploadPreview: vi.fn(), saveAgreementUploadImage: vi.fn(), vite_url: 'https://example.test',
  deleteUploadDocument: vi.fn(), getUploadDocumentPageData: vi.fn(), getUploadDocumentReport: vi.fn(), saveUploadDocument: vi.fn(),
  getBookingPaymentStatusPageData: vi.fn()
}));

afterEach(() => { cleanup(); vi.clearAllMocks(); });
const companySelection = { selected: { code: '1', name: 'Test Company' } };
const menuList = id => [{ id, canView: 'Y', canEdit: 'Y', canDelete: 'Y' }];

test('Agreement Upload Details loads the selected status and opens the agreement preview', async () => {
  getAgreementUploadDetails.mockResolvedValue([{ SRNO: 7, SRNOXT: 1, BOOKING_DATE: '01/02/2026', NAME_DTL: 'Mira Customer', MOBILE_NO: '9876543210', PLOT_NO: 'A-1', EXECTIVE: 'Alex' }]);
  getAgreementUploadPreview.mockResolvedValue('<main>Agreement document</main>');
  render(<AgreementuploaddetailsPage companySelection={companySelection} menuList={menuList(37)} />);
  expect(await screen.findByText('Mira Customer')).toBeTruthy();
  expect(getAgreementUploadDetails).toHaveBeenCalledWith('1', '1');
  fireEvent.click(screen.getByRole('button', { name: /View Agreement/ }));
  expect(await screen.findByTitle('Agreement preview')).toBeTruthy();
  expect(getAgreementUploadPreview).toHaveBeenCalledWith('1', '7');
});

test('Upload Document loads company customers and submits the selected attachment', async () => {
  getUploadDocumentPageData.mockResolvedValue([{ CUST_CODE: 'C1', CUST_DETAILS: 'Mira Customer - Plot A1', PLOT_SRNO: '19' }]);
  getUploadDocumentReport.mockResolvedValue([{ SRNO: 4, SRNOXT: 1, TDATE: '01/02/2026', NAME: 'Mira Customer', PLOT_NO: 'A1', MOBILE_NO: '9876543210', TTYPE: 'Document' }]);
  saveUploadDocument.mockResolvedValue({ success: true, message: 'Document uploaded successfully.' });
  render(<UploaddocumentPage companySelection={companySelection} menuList={menuList(46)} />);
  expect(await screen.findByText('Mira Customer')).toBeTruthy();
  fireEvent.change(screen.getByLabelText(/Select Customer/), { target: { value: 'C1|19' } });
  fireEvent.change(screen.getByLabelText('Remark *'), { target: { value: 'Signed form' } });
  const file = new File(['document'], 'form.pdf', { type: 'application/pdf' });
  fireEvent.change(screen.getByLabelText(/Attachment/), { target: { files: [file] } });
  fireEvent.click(screen.getByRole('button', { name: 'Upload Document' }));
  await waitFor(() => expect(saveUploadDocument).toHaveBeenCalledTimes(1));
  const body = saveUploadDocument.mock.calls[0][0];
  expect(body.get('cpCode')).toBe('1');
  expect(body.get('customerCode')).toBe('C1');
  expect(body.get('plotSrno')).toBe('19');
  expect(body.get('file').name).toBe('form.pdf');
});

test('Booking Payment Status matches the MVC report layout and applies project/date filters', async () => {
  getBookingPaymentStatusPageData.mockResolvedValue({ projects: [{ PROJECT_CODE: 12, NAME: 'North Project' }], rows: [
    { SRNOXT: 1, PLOT_SRNO: 44, CUST_CODE: 'C1', PARTATION_SRNO: 1, PLOT_NO: 'A1', NAME_DTL: 'Mira Customer', ADMIN_NAME: 'Alex', BOOKING_DATE: '01/02/2026', AGGR_AMT: '500000', FIRM_NAME: 'FRM', TRANSACTION_DATE: '10/02/2026', TRANSACTION_TYPE: 'Token', TRANS_AMOUNT: '10000', RECEIPT_NO: 'R1', REMARK: 'Token paid', CHQ_BANK: 'Test Bank', CREDITED: '170000', BALANCE: '330000', RATE: '500', AREA_SQ_FT: '1000' },
    { SRNOXT: 2, PARTATION_SRNO: 2, PLOT_NO: 'A1', NAME_DTL: 'Mira Customer', ADMIN_NAME: 'Alex', BOOKING_DATE: '01/02/2026', AGGR_AMT: '500000', FIRM_NAME: 'FRM', TRANSACTION_DATE: '11/02/2026', TRANSACTION_TYPE: 'Down Payment', TRANS_AMOUNT: '20000', RECEIPT_NO: 'R2', REMARK: 'Second payment', CHQ_BANK: 'Test Bank', CREDITED: '170000', BALANCE: '330000', RATE: '500', AREA_SQ_FT: '1000' }
  ] });
  render(<BookingpaymentstatusPage companySelection={companySelection} menuList={menuList(53)} />);
  expect(await screen.findByText('Mira Customer')).toBeTruthy();
  expect(screen.getAllByRole('heading', { name: /Booking Payment Status/ })).toHaveLength(2);
  expect(screen.queryByText('Sr/No')).toBeNull();
  expect(screen.getByRole('button', { name: 'Plot Details' })).toBeTruthy();
  expect(screen.getByText('Token paid')).toBeTruthy();
  const reportRows = document.querySelectorAll('.booking-table tbody tr');
  expect(reportRows).toHaveLength(2);
  expect(reportRows[1].cells[0].textContent).toBe('');
  expect(reportRows[1].cells[6].textContent).toContain('11/02/2026');
  fireEvent.change(screen.getByLabelText('From Booking Date'), { target: { value: '2026-02-01' } });
  fireEvent.change(screen.getByLabelText('To Booking Date'), { target: { value: '2026-02-28' } });
  fireEvent.click(screen.getByLabelText('Select Project'));
  fireEvent.click(screen.getByRole('option', { name: 'North Project' }));
  fireEvent.click(screen.getByRole('button', { name: 'Search' }));
  await waitFor(() => expect(getBookingPaymentStatusPageData).toHaveBeenLastCalledWith('1', { projectCode: '12', fdate: '2026-02-01', tdate: '2026-02-28' }, expect.any(AbortSignal)));
});
