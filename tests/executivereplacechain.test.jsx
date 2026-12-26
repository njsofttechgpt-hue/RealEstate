// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import ExectivereplacechainPage from '../src/pages/exectivereplacechain.jsx';
import { getReplaceChainPageData, lookupReplaceChainExecutive, saveReplaceChain, inactiveReplaceChain } from '../src/services/sacchidanandApi.js';

vi.mock('../src/services/sacchidanandApi.js', () => ({
  getReplaceChainPageData: vi.fn(),
  lookupReplaceChainExecutive: vi.fn(),
  saveReplaceChain: vi.fn(),
  inactiveReplaceChain: vi.fn()
}));

vi.mock('../src/utils/confirmation.js', () => ({
  confirmAction: vi.fn().mockResolvedValue(true),
  showLoadingAlert: vi.fn(() => vi.fn())
}));

const companySelection = { selected: { code: '1', name: 'Test Company' } };
const editableMenus = [{ id: 47, canView: 'Y', canEdit: 'Y' }];
const activeEntry = {
  SRNO: '77', SRNOXT: '1', TDTIME: '2026-12-24', USERNAME: 'OLDUSER', MEMB_NAME: 'Old Executive',
  COMMPER: '5', RUSERNAME: 'NEWUSER', RMEMB_NAME: 'New Executive', FLAG: 'Y'
};

beforeEach(() => {
  vi.clearAllMocks();
  getReplaceChainPageData.mockResolvedValue({ rows: [activeEntry] });
  lookupReplaceChainExecutive.mockImplementation(async (_cp, username) => [{
    MEMB_CODE: username === 'OLDUSER' ? '11' : '22',
    MEMB_NAME: username === 'OLDUSER' ? 'Old Executive' : 'New Executive',
    COMMPER: '5'
  }]);
  saveReplaceChain.mockResolvedValue({ success: true, message: 'Replacement saved.' });
  inactiveReplaceChain.mockResolvedValue({ success: true, message: 'Entry inactivated.' });
});

afterEach(cleanup);

describe('Executive Replace Chain', () => {
  test('looks up both executives, saves replacement, and reloads the MVC replacement list', async () => {
    render(<ExectivereplacechainPage companySelection={companySelection} menuList={editableMenus} />);

    expect(await screen.findByText('Old Executive')).toBeTruthy();
    fireEvent.change(document.getElementById('replace-chain-member'), { target: { value: 'OLDUSER' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Find', exact: true })[0]);
    expect(await screen.findByText(/Commission: 5%/)).toBeTruthy();

    fireEvent.change(document.getElementById('replace-chain-target'), { target: { value: 'NEWUSER' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Find', exact: true })[1]);
    expect(await screen.findByText('New Executive')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
    await waitFor(() => expect(saveReplaceChain).toHaveBeenCalledWith('1', '11', '22'));
    expect(await screen.findByText('Replacement saved.')).toBeTruthy();
    await waitFor(() => expect(getReplaceChainPageData).toHaveBeenCalledTimes(2));
  });

  test('inactivates an active replacement entry when edit permission is granted', async () => {
    render(<ExectivereplacechainPage companySelection={companySelection} menuList={editableMenus} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Inactivate' }));
    await waitFor(() => expect(inactiveReplaceChain).toHaveBeenCalledWith('1', '77'));
    expect(await screen.findByText('Entry inactivated.')).toBeTruthy();
  });

  test('keeps the list visible but hides replacement mutations for view-only permission', async () => {
    render(<ExectivereplacechainPage companySelection={companySelection} menuList={[{ id: 47, canView: 'Y', canEdit: 'N' }]} />);
    expect(await screen.findByText('Old Executive')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Submit' })).toBeNull();
    expect(screen.getByText('View Only')).toBeTruthy();
  });
});
