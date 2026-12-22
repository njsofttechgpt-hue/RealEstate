// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { ExecutiveAssignmentEditor, PlotDetailsModal } from '../src/pages/customerentrymodify.jsx';
import { getAgreementExecutivePageData, getAgreementPlotDetails } from '../src/services/sacchidanandApi.js';

vi.mock('../src/services/sacchidanandApi.js', async importOriginal => {
  const actual = await importOriginal();
  return {
    ...actual,
    getAgreementExecutivePageData: vi.fn(),
    getAgreementPlotDetails: vi.fn()
  };
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

test('Plot Details keeps customer summary and plot fields visible in the compact modal', async () => {
  const loadPlot = vi.fn().mockResolvedValue({
    PROJECT_NAME: 'Riverside Park',
    PLOT_NO: 'A-1',
    MEASUREMENT: '20x30',
    PLOT_STATUS: 'Available'
  });

  render(
    <PlotDetailsModal
      cpCode="1"
      entry={{ SRNO: 51, NAME_DTL: 'Asha Patil', MOBILE_NO: '9876543210', TTYPE: 'Agreement' }}
      onClose={() => {}}
      loadPlot={loadPlot}
    />
  );

  expect(await screen.findByText('Asha Patil')).toBeTruthy();
  expect(screen.getByText('9876543210')).toBeTruthy();
  expect(screen.getByText('Riverside Park')).toBeTruthy();
  expect(screen.getByText('20x30')).toBeTruthy();
});

test('Executive Assignment loads and displays customer and plot details with the pay amount', async () => {
  getAgreementPlotDetails.mockResolvedValue([{
    PROJECT_NAME: 'Maya Nagri 4',
    PLOT_NO: '612',
    PLOT_STATUS: 'Agreement',
    MEASUREMENT: '14.20*15.00',
    AREA_SQ_FT: '203.39',
    RATE: '950',
    TOTAL_COST: '2079825.5'
  }]);
  getAgreementExecutivePageData.mockResolvedValue({
    executives: [{ MEMB_CODE: 8, CUST_DTL: 'Senior Person' }],
    assignedMemberCode: '8',
    rows: [{ SRNO: 1, MEMB_CODE: 8, USERNAME: 'SENIOR001', MEMB_NAME: 'Senior Person', TTYPE: 'M' }]
  });

  render(
    <ExecutiveAssignmentEditor
      cpCode="1"
      entry={{ SRNO: 51, CPCODE: 1, MEMB_CODE: 8, NAME_DTL: 'Asha Patil', MOBILE_NO: '9876543210', TTYPE: 'Agreement' }}
      canEdit
      onClose={() => {}}
      onUpdated={() => {}}
    />
  );

  expect(await screen.findByText('Asha Patil')).toBeTruthy();
  expect(screen.getByText('9876543210')).toBeTruthy();
  expect(screen.getByText('Agreement')).toBeTruthy();
  expect(screen.getByText('612')).toBeTruthy();
  expect(screen.getByText('Maya Nagri 4')).toBeTruthy();
  expect(screen.getByText('14.20*15.00')).toBeTruthy();
  expect(screen.getByText('203.39*950=2079825.5')).toBeTruthy();
  expect(getAgreementPlotDetails).toHaveBeenCalledWith('1', '51', expect.any(AbortSignal));
});
