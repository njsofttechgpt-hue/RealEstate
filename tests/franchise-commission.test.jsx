// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import FranchisecommissionPage from '../src/pages/franchisecommission.jsx';
import { getFranchiseCommissionStatement } from '../src/services/sacchidanandApi.js';

vi.mock('../src/services/sacchidanandApi.js', () => ({
  getFranchiseCommissionStatement: vi.fn()
}));

afterEach(() => { cleanup(); vi.clearAllMocks(); });

test('loads the commission report automatically using today for both date filters', async () => {
  getFranchiseCommissionStatement.mockResolvedValue({ rows: [], columns: [] });
  render(<FranchisecommissionPage companySelection={{ selected: { code: '1' } }} menuList={[{ id: 31, canView: 'Y' }]} />);

  const today = new Date();
  const isoDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const displayDate = `${isoDate.slice(8, 10)}/${isoDate.slice(5, 7)}/${isoDate.slice(0, 4)}`;

  expect(screen.getByRole('textbox', { name: 'From Date' }).value).toBe(displayDate);
  expect(screen.getByRole('textbox', { name: 'To Date' }).value).toBe(displayDate);
  await waitFor(() => expect(getFranchiseCommissionStatement).toHaveBeenCalledWith('1', isoDate, isoDate, expect.any(AbortSignal)));
});
