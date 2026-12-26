// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { getDashboardData, getDashboardPageData } from '../src/services/sacchidanandApi.js';

vi.mock('../src/services/sacchidanandApi.js', () => ({
  getDashboardPageData: vi.fn(),
  getDashboardData: vi.fn(),
  unpack: value => value
}));

import SacchidanandDashboard from '../src/pages/sacchidanand-dashboard.jsx';

afterEach(() => { cleanup(); vi.clearAllMocks(); });

test('AGENT dashboard hides company, project and executive filters and both charts', () => {
  render(
    <MemoryRouter>
      <SacchidanandDashboard
        user={{ ttype: 'AGENT' }}
        menuList={[{ id: 4, name: 'Dashboard', page: 'dashboard', canView: 'Y', canEdit: 'N', submenuItems: [] }]}
        companySelection={{
          selected: { code: '1', name: 'Test Company' },
          companies: [{ code: '1', name: 'Test Company' }],
          loading: false,
          onSelect: vi.fn()
        }}
      />
    </MemoryRouter>
  );

  expect(screen.getByText('Sacchidanand Dashboard')).toBeTruthy();
  expect(screen.queryByText('Company')).toBeNull();
  expect(screen.queryByText('Project')).toBeNull();
  expect(screen.queryByText('Executive')).toBeNull();
  expect(screen.queryByText(/Business Chart/)).toBeNull();
  expect(screen.queryByText(/Plots Details Chart/)).toBeNull();
});

test('dashboard shows animated chart placeholders while data loads', () => {
  getDashboardPageData.mockResolvedValue({ projects: [], executives: [] });
  getDashboardData.mockReturnValue(new Promise(() => {}));

  render(
    <MemoryRouter>
      <SacchidanandDashboard
        menuList={[{ id: 4, name: 'Dashboard', page: 'dashboard', canView: 'Y', canEdit: 'N', submenuItems: [] }]}
        companySelection={{
          selected: { code: '1', name: 'Test Company' },
          companies: [{ code: '1', name: 'Test Company' }],
          loading: false,
          onSelect: vi.fn()
        }}
      />
    </MemoryRouter>
  );

  expect(screen.getByRole('status', { name: 'Loading dashboard charts' })).toBeTruthy();
  expect(screen.getByRole('status', { name: 'Loading plot chart' })).toBeTruthy();
});
