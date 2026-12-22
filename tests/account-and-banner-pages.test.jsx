// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import ChangepasswordPage from '../src/pages/changepassword.jsx';
import UploadbannerPage from '../src/pages/uploadbanner.jsx';
import { changePassword, getUploadBannerDetails, inactiveUploadBanner, saveUploadBanner } from '../src/services/sacchidanandApi.js';

vi.mock('../src/services/sacchidanandApi.js', () => ({
  changePassword: vi.fn(),
  getUploadBannerDetails: vi.fn(),
  inactiveUploadBanner: vi.fn(),
  saveUploadBanner: vi.fn(),
  vite_url: '/mvc'
}));

afterEach(() => { cleanup(); vi.clearAllMocks(); });

test('validates and submits a password change, then clears the fields', async () => {
  changePassword.mockResolvedValue({ success: true, message: 'Password updated successfully.' });
  window.confirm = vi.fn(() => true);
  render(<ChangepasswordPage/>);

  fireEvent.change(screen.getByLabelText('Current Password'), { target: { value: 'old-secret' } });
  fireEvent.change(screen.getByLabelText('New Password'), { target: { value: 'new-secret' } });
  fireEvent.change(screen.getByLabelText('Confirm New Password'), { target: { value: 'different' } });
  fireEvent.click(screen.getByRole('button', { name: /Update Password/ }));
  expect((await screen.findByRole('alert')).textContent).toContain('New passwords do not match.');
  expect(changePassword).not.toHaveBeenCalled();

  fireEvent.change(screen.getByLabelText('Confirm New Password'), { target: { value: 'new-secret' } });
  fireEvent.click(screen.getByRole('button', { name: /Update Password/ }));
  await waitFor(() => expect(changePassword).toHaveBeenCalledWith('old-secret', 'new-secret', 'new-secret'));
  expect((await screen.findByRole('status')).textContent).toContain('Password updated successfully.');
  expect(screen.getByLabelText('Current Password').value).toBe('');
});

test('loads inactive banners and uploads an image with the banner configuration', async () => {
  getUploadBannerDetails.mockResolvedValue([{ SRNO: 1, TTYPE: 'APP_SLIDER1', HEAD: 'Home Banner', MSG: 'Current caption', FLAG: 'N', IMG: '' }]);
  saveUploadBanner.mockResolvedValue({ success: true, message: 'Banner updated successfully.' });
  render(<UploadbannerPage companySelection={{ selected: { code: '1' } }} menuList={[{ id: 26, canView: 'Y', canEdit: 'Y' }]}/>);

  expect(await screen.findByText('Home Banner')).toBeTruthy();
  expect(screen.getByRole('switch', { name: 'Activate Home Banner' }).disabled).toBe(true);
  fireEvent.change(screen.getByLabelText('Upload Image'), { target: { files: [new File(['gif'], 'banner.gif', { type: 'image/gif' })] } });
  await waitFor(() => expect(screen.getByRole('switch', { name: 'Activate Home Banner' }).disabled).toBe(false));
  fireEvent.click(screen.getByRole('switch', { name: 'Activate Home Banner' }));
  await waitFor(() => expect(saveUploadBanner).toHaveBeenCalledTimes(1));
  const body = saveUploadBanner.mock.calls[0][0];
  expect(body.get('cpCode')).toBe('1');
  expect(body.get('type')).toBe('APP_SLIDER1');
  expect(body.get('message')).toBe('Current caption');
  expect(body.get('file').name).toBe('banner.gif');
});

test('deactivates an active banner when edit permission is granted', async () => {
  getUploadBannerDetails.mockResolvedValue([{ SRNO: 7, TTYPE: 'APP_SLIDER2', HEAD: 'Offers', MSG: 'Sale', FLAG: 'Y', IMG: 'banner.png' }]);
  inactiveUploadBanner.mockResolvedValue({ success: true, message: 'Banner made inactive successfully.' });
  window.confirm = vi.fn(() => true);
  render(<UploadbannerPage companySelection={{ selected: { code: '2' } }} menuList={[{ id: 26, canView: 'Y', canEdit: 'Y' }]}/>);

  expect((await screen.findByAltText('Offers')).getAttribute('src')).toBe('http://localhost:3000/UploadImages/banner.png');
  fireEvent.click(await screen.findByRole('switch', { name: 'Deactivate Offers' }));
  await waitFor(() => expect(inactiveUploadBanner).toHaveBeenCalledWith('2', '7'));
  expect((await screen.findByRole('status')).textContent).toContain('Banner made inactive successfully.');
});
