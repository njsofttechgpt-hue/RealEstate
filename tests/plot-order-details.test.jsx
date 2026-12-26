// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import PlotorderdetailsPage from '../src/pages/plotorderdetails.jsx';
import { getPlotOrderDetailsPageData } from '../src/services/sacchidanandApi.js';

vi.mock('../src/services/sacchidanandApi.js', async importOriginal => {
  const actual = await importOriginal();
  return { ...actual, getPlotOrderDetailsPageData: vi.fn() };
});

afterEach(() => { cleanup(); vi.clearAllMocks(); });

test('loads Plot Order Details for All Companies', async () => {
  getPlotOrderDetailsPageData.mockResolvedValue({ projects: [], rows: [] });
  render(<MemoryRouter><PlotorderdetailsPage
    companySelection={{ selected: { code: '0' } }}
    menuList={[{ id: 19, canView: 'Y' }]}
  /></MemoryRouter>);

  expect(await screen.findByText('Sale Order Report')).toBeTruthy();
  await waitFor(() => expect(getPlotOrderDetailsPageData).toHaveBeenCalledWith(
    '0',
    expect.objectContaining({ projectCode: '0' }),
    expect.any(AbortSignal)
  ));
  expect(screen.queryByText('Select a specific company to view plot orders.')).toBeNull();
});
