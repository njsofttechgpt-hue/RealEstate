// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import PlotareadetailsPage from '../src/pages/plotareadetails.jsx';
import { getPlotAreaDetails } from '../src/services/sacchidanandApi.js';

vi.mock('../src/services/sacchidanandApi.js', () => ({ getPlotAreaDetails: vi.fn() }));
vi.mock('../src/pages/reportExports.js', () => ({ exportBranded: vi.fn() }));

afterEach(() => { cleanup(); vi.clearAllMocks(); });

test('Plot Area Details loads all-company rows and calculates the report totals', async () => {
  getPlotAreaDetails.mockResolvedValue([
    { SRNOXT: 1, NAME: 'LOTUS PARK', TOTAL_AREA: '172511.92', TOTAL_AREA_SOLD: '85651.15', REM_AREA: '86860.77', ARERAGE_RATE_SQFT: '1217.19' },
    { SRNOXT: 2, NAME: 'LOTUS HEIGHTS', TOTAL_AREA: '100', TOTAL_AREA_SOLD: '25', REM_AREA: '75', ARERAGE_RATE_SQFT: '1000' }
  ]);

  render(<MemoryRouter><PlotareadetailsPage companySelection={{ selected: { code: '0', name: 'All Companies' } }} /></MemoryRouter>);

  expect(await screen.findByText('LOTUS PARK')).toBeTruthy();
  expect(screen.getByText('LOTUS HEIGHTS')).toBeTruthy();
  expect(screen.getByText('1,72,611.92')).toBeTruthy();
  expect(screen.getByText('85,676.15')).toBeTruthy();
  expect(screen.getByText('86,935.77')).toBeTruthy();
  expect(screen.getByText('1,108.60')).toBeTruthy();
  expect(getPlotAreaDetails).toHaveBeenCalledWith('0', expect.any(AbortSignal));
});
