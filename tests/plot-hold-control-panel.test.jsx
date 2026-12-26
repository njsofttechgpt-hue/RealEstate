// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import PlotholdcontrolpanelPage from '../src/pages/plotholdcontrolpanel.jsx';
import { changePlotHoldStatus, getPlotHoldPageData, getPlotHoldProjectData } from '../src/services/sacchidanandApi.js';
import { confirmAction } from '../src/utils/confirmation.js';
import { showToast } from '../src/components/ToastNotifications.jsx';

vi.mock('../src/services/sacchidanandApi.js', () => ({
  changePlotHoldStatus: vi.fn(),
  getPlotHoldPageData: vi.fn(),
  getPlotHoldProjectData: vi.fn()
}));
vi.mock('../src/utils/confirmation.js', () => ({ confirmAction: vi.fn() }));
vi.mock('../src/pages/reportExports.js', () => ({ exportBranded: vi.fn() }));
vi.mock('../src/components/ToastNotifications.jsx', () => ({ showToast: vi.fn() }));

afterEach(() => { cleanup(); vi.clearAllMocks(); });
const menuList = [{ id: 61, canView: 'Y', canEdit: 'Y' }];
const projectData = status => ({
  project: [{ PROJECT_CODE: '10', NAME: 'North Project', PLOTS_QTY: '15', MAUJA: 'Village', KHASARA: '42', TALUKA: 'Taluka', DISTRICT: 'District' }],
  counts: [{ TOTAL_PLOTS: 15, AVALIBLE: 5, SOLD: 3, HOLD: status === 'Hold' ? 3 : 2, TOKEN: 2, CANCELLED: 3 }],
  rows: [{ SRNO: 91, SRNOXT: 1, TDATE: '01/02/2026', PROJECT_NAME: 'North Project', PLOT_NO: 'A-1', MEASUREMENT: '20x30', AREA_SQ_MTR: '60', AREA_SQ_FT: '645', RATE: '500', DP: '20', TENNURE: '60', PLOT_STATUS: status, CAN_EDIT: true }]
});

test('Plot Hold Control Panel loads project plots and holds an active plot', async () => {
  getPlotHoldPageData.mockResolvedValue({ projects: [{ PROJECT_CODE: 10, COMPANY_CODE: '1', CAN_EDIT: true, NAME: 'North Project' }] });
  getPlotHoldProjectData.mockResolvedValueOnce(projectData('Active')).mockResolvedValueOnce(projectData('Hold'));
  changePlotHoldStatus.mockResolvedValue({ success: true, message: 'Status updated successfully.' });
  confirmAction.mockResolvedValue(true);

  render(<PlotholdcontrolpanelPage menuList={menuList} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Select Project' }));
  fireEvent.click(await screen.findByRole('option', { name: 'North Project [10] · Company 1' }));

  expect(await screen.findByText('A-1')).toBeTruthy();
  expect(getPlotHoldPageData).toHaveBeenCalledWith('0', expect.any(AbortSignal));
  expect(getPlotHoldProjectData).toHaveBeenCalledWith('1', '10', 'TOTAL_PLOTS', expect.any(AbortSignal));
  fireEvent.click(screen.getByRole('button', { name: 'Hold' }));

  await waitFor(() => expect(changePlotHoldStatus).toHaveBeenCalledWith('1', '10', '91', 'Hold'));
  await waitFor(() => expect(showToast).toHaveBeenCalledWith('success', 'Status updated successfully.'));
  expect(await screen.findByText('Hold', { selector: 'span' })).toBeTruthy();
  expect(getPlotHoldProjectData).toHaveBeenLastCalledWith('1', '10', 'TOTAL_PLOTS', undefined);
});

test('Plot Hold Control Panel reports request failures as toasts instead of inline alerts', async () => {
  getPlotHoldPageData.mockRejectedValue(new Error('Projects failed to load.'));
  const { container } = render(<PlotholdcontrolpanelPage menuList={menuList} />);

  await waitFor(() => expect(showToast).toHaveBeenCalledWith('error', 'Projects failed to load.'));
  expect(container.querySelector('.alert-danger')).toBeNull();
});

test('Plot Hold Control Panel preserves read-only access', async () => {
  getPlotHoldPageData.mockResolvedValue({ projects: [{ PROJECT_CODE: 10, COMPANY_CODE: '1', NAME: 'North Project' }] });
  getPlotHoldProjectData.mockResolvedValue(projectData('Active'));
  render(<PlotholdcontrolpanelPage menuList={[{ id: 61, canView: 'Y', canEdit: 'N' }]} />);

  fireEvent.click(await screen.findByRole('button', { name: 'Select Project' }));
  fireEvent.click(await screen.findByRole('option', { name: 'North Project [10] · Company 1' }));
  expect(await screen.findByText('A-1')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Hold', exact: true })).toBeNull();
  expect(changePlotHoldStatus).not.toHaveBeenCalled();
});
