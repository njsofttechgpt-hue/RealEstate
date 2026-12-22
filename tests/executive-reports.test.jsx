// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import SaleagentcommissionPage from '../src/pages/saleagentcommission.jsx';
import Saleagentcommission2Page from '../src/pages/saleagentcommission2.jsx';
import ExectivecommissionPage from '../src/pages/exectivecommission.jsx';
import ExecutiveadvancedetailsPage from '../src/pages/executiveadvancedetails.jsx';
import {
  getExecutiveAdvancePageData, getExecutiveAdvanceReport, getExecutiveCommissionStatement,
  getSaleAgentCommission2Details, getSaleAgentCommission2PageData,
  getExecutiveDetails, getSaleAgentCommissionPageData, getSaleAgentCommissionStatement
} from '../src/services/sacchidanandApi.js';

vi.mock('../src/services/sacchidanandApi.js', () => ({
  getExecutiveAdvancePageData: vi.fn(), getExecutiveAdvanceReport: vi.fn(), getExecutiveCommissionStatement: vi.fn(),
  getSaleAgentCommission2Details: vi.fn(), getSaleAgentCommission2PageData: vi.fn(),
  getExecutiveDetails: vi.fn(), getSaleAgentCommissionPageData: vi.fn(), getSaleAgentCommissionStatement: vi.fn()
}));

afterEach(() => { cleanup(); vi.clearAllMocks(); });
const companySelection = { selected: { code: '8', name: 'Selected Company' } };

 test('Sale Agent Commission loads the MVC payment statement and totals', async () => {
  getExecutiveDetails.mockResolvedValue({ executives: [{ MEMB_CODE: 17, USERDTL: 'Executive One' }] });
  getSaleAgentCommissionStatement.mockResolvedValue({
    tables: [[{ MEMB_NAME: 'Executive One', MOBILE_NO: '9876543210', PANNO_FORMNO: 'PAN1' }], [{ TDATE: '2026-12-01', CUST_DETAILS: 'Customer One', PLOT_DETAILS: 'A-1', REC_NO: 'R-1', PERC: 5, CR: 1000, BV_AMT: 100, PAY_AMT: 200, TDS: 10, PROCC: 5, NET_AMT: 185 }], [{ AMT: 20 }], [{ BV: 500 }], [{ BV: 400 }], [{ AMT: 5 }]],
    companyDetails: [{ FULL_NAME: 'Statement Company Full Name' }], companyName: 'Statement Company Full Name', companyAddress: 'Global Company Address'
  });
  render(<SaleagentcommissionPage companySelection={companySelection} menuList={[{ id: 10, canView: 'Y' }]} />);
  await waitFor(() => expect(getExecutiveDetails).toHaveBeenCalledWith('8', expect.any(AbortSignal)));
  await screen.findByText('Executive');
  fireEvent.click(document.getElementById('sale-agent-executive'));
  fireEvent.click(screen.getByRole('option', { name: 'Executive One' }));
  fireEvent.click(screen.getByRole('button', { name: 'Search', exact: true }));
  expect(await screen.findByText('Customer One')).toBeTruthy();
  expect(screen.getAllByText('Statement Company Full Name').length).toBeGreaterThan(0);
  expect(screen.getByText('Global Company Address')).toBeTruthy();
  expect(screen.getAllByText('185.00').length).toBeGreaterThan(0);
  expect(getSaleAgentCommissionStatement).toHaveBeenCalledWith('8', '17', expect.any(String), expect.any(String));
});

test('Sale Agent Commission flattens nested executive API rows into selectable options', async () => {
  getExecutiveDetails.mockResolvedValue([[{ MEMBER_CODE: 29, EXECUTIVE_NAME: 'Fallback Executive' }, { MEMB_CODE: 30 }]]);
  render(<SaleagentcommissionPage companySelection={companySelection} menuList={[{ id: 10, canView: 'Y' }]} />);
  await waitFor(() => expect(getExecutiveDetails).toHaveBeenCalledWith('8', expect.any(AbortSignal)));
  fireEvent.click(document.getElementById('sale-agent-executive'));
  expect(await screen.findByRole('option', { name: 'Fallback Executive' })).toBeTruthy();
  expect(screen.getByRole('option', { name: '30' })).toBeTruthy();
});

test('Sale Agent Commission 2 loads executive plot details when executive changes', async () => {
  getSaleAgentCommission2PageData.mockResolvedValue({ executives: [{ MEMB_CODE: 23, USERDTL: 'Executive Two' }] });
  getSaleAgentCommission2Details.mockResolvedValue({ details: [{ TOKEN_DATE: '2026-12-01', NAME_DTL: 'Plot Customer', PLOT_NO: 'B-4', AREA_SQ_FT: 100, TOTAL_COST: 5000, PERC: 5, PERC_AMT: 250, SQ_FT_RS: 2.5, REC_AMT: 1000, COMMISSION: 100, BALANCE: 900 }], executiveDetails: [{ USERDTL: 'Executive Two' }], companyDetails: [{ FULL_NAME: 'Selected Company Full Name' }] });
  render(<Saleagentcommission2Page companySelection={companySelection} menuList={[{ id: 25, canView: 'Y' }]} />);
  await screen.findByText('Executive');
  fireEvent.click(document.getElementById('sale-agent-plot-executive'));
  fireEvent.click(screen.getByRole('option', { name: 'Executive Two' }));
  expect(await screen.findByText('Plot Customer')).toBeTruthy();
  expect(getSaleAgentCommission2Details).toHaveBeenCalledWith('8', '23', expect.any(AbortSignal));
});

test('Executive Commission searches and displays the dynamic statement columns', async () => {
  getExecutiveCommissionStatement.mockResolvedValue({ rows: [{ COMMISSION: 350, TDS: 10, OTH: 5, TOTAL: 335, ADVANCE: 0, PENALTY: 0, BALANCE: 335 }], columns: ['Commission', 'TDS', 'Oth', 'Total', 'Advance', 'Penalty', 'Balance'], companyDetails: [{ FULL_NAME: 'Commission Company' }] });
  render(<ExectivecommissionPage companySelection={companySelection} menuList={[{ id: 5, canView: 'Y' }]} />);
  fireEvent.click(screen.getByRole('button', { name: 'Search', exact: true }));
  expect(await screen.findByText('Commission Company')).toBeTruthy();
  expect(screen.getAllByText('335.00').length).toBeGreaterThan(0);
  expect(getExecutiveCommissionStatement).toHaveBeenCalledWith('8', expect.any(String), expect.any(String));
});

test('Executive Advance Details loads all executives by default and sums filtered advances', async () => {
  getExecutiveAdvancePageData.mockResolvedValue({ executives: [{ MEMB_CODE: 17, USERDTL: 'Executive One' }] });
  getExecutiveAdvanceReport.mockResolvedValue([{ SRNOXT: 1, ADV_DATE: '2026-12-01', USERNAME: 'user1', MEMB_NAME: 'Executive One', MOBILE_NO: '9876543210', TRANS_TYPE: 'Cash', REMARK: 'Advance', DR: 2500 }]);
  render(<ExecutiveadvancedetailsPage companySelection={companySelection} menuList={[{ id: 62, canView: 'Y' }]} />);
  expect(await screen.findByText('01/12/2026')).toBeTruthy();
  await waitFor(() => expect(getExecutiveAdvanceReport).toHaveBeenCalledWith('8', expect.any(String), expect.any(String), '0'));
  expect(screen.getAllByText('2,500.00').length).toBeGreaterThan(0);
});
