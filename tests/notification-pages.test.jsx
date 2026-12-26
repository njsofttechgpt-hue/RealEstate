// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import NotificationlistPage from '../src/pages/notificationlist.jsx';
import SendnotificationsmsPage from '../src/pages/sendnotificationsms.jsx';
import { getNotificationPageData, getNotificationReport, sendAdminNotification } from '../src/services/sacchidanandApi.js';

vi.mock('../src/services/sacchidanandApi.js', () => ({ getNotificationPageData: vi.fn(), getNotificationReport: vi.fn(), sendAdminNotification: vi.fn() }));

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.clearAllMocks(); });
const companySelection = { selected: { code: '1', name: 'Test Company', FULL_NAME: 'Test Company Ltd' } };
const menuList = [
  { id: 41, canView: 'Y', canEdit: 'Y' },
  { id: 42, canView: 'Y', canEdit: 'N' }
];

 test('Notification List loads a report and opens the send composer modal', async () => {
  getNotificationReport.mockResolvedValue([{ SRNOXT: 1, SENDDATE: '2026-12-19', TITLE: 'Service Update', TDESCRIPTION: 'A new update is available.', TTYPE: 'All', ADMINUSER: 'Admin' }]);
  getNotificationPageData.mockResolvedValue({ recipients: [{ MOBILE_NO: '9876543210', NDTL: 'Alex Customer' }] });
  sendAdminNotification.mockResolvedValue({ success: true, message: 'Notification sent to 2 recipient(s). Failed: 0.' });
  window.confirm = vi.fn(() => true);

  render(<NotificationlistPage companySelection={companySelection} menuList={menuList}/>);
  expect(await screen.findByText('Service Update')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /Send Notification/ }));
  expect(await screen.findByRole('dialog', { name: 'Send Notification' })).toBeTruthy();
  fireEvent.change(screen.getByLabelText(/Send to/), { target: { value: 'All' } });
  fireEvent.change(screen.getByLabelText(/Title/), { target: { value: 'New notice' } });
  fireEvent.change(screen.getByLabelText(/Message/), { target: { value: 'Please check the latest update.' } });
  fireEvent.click(screen.getAllByRole('button', { name: /Send Notification/ })[1]);
  await waitFor(() => expect(sendAdminNotification).toHaveBeenCalledTimes(1));
  expect(sendAdminNotification.mock.calls[0][0]).toBeInstanceOf(FormData);
  expect(await screen.findByRole('status')).toBeTruthy();
  expect(getNotificationReport).toHaveBeenCalledTimes(2);
});

test('standalone Send Notification page shows the form and keeps send disabled without edit access', async () => {
  getNotificationPageData.mockResolvedValue({ recipients: [{ MOBILE_NO: '9876543210', NDTL: 'Alex Customer' }] });
  render(<SendnotificationsmsPage companySelection={companySelection} menuList={[{ id: 41, canView: 'Y', canEdit: 'N' }]}/>);
  expect(await screen.findByText('You have view-only access and cannot send notifications.')).toBeTruthy();
  expect(getNotificationPageData).toHaveBeenCalledWith('1');
  expect(sendAdminNotification).not.toHaveBeenCalled();
});

test('Notification List shows the Send Notification button for view-only users but prevents sending', async () => {
  getNotificationReport.mockResolvedValue([]);
  getNotificationPageData.mockResolvedValue({ recipients: [{ MOBILE_NO: '9876543210', NDTL: 'Alex Customer' }] });
  render(<NotificationlistPage companySelection={companySelection} menuList={[
    { id: 41, canView: 'Y', canEdit: 'N' },
    { id: 42, canView: 'Y', canEdit: 'N' }
  ]}/>);

  const sendButton = await screen.findByRole('button', { name: /Send Notification/ });
  expect(sendButton.classList.contains('btn-sm')).toBe(true);
  fireEvent.click(sendButton);
  const dialog = await screen.findByRole('dialog', { name: 'Send Notification' });
  expect(await screen.findByText('You have view-only access and cannot send notifications.')).toBeTruthy();
  expect(dialog.querySelector('button[type="submit"]')).toBeNull();
  expect(sendAdminNotification).not.toHaveBeenCalled();
});

test('Notification List falls back to its page permission when the send menu is absent', async () => {
  getNotificationReport.mockResolvedValue([]);
  getNotificationPageData.mockResolvedValue({ recipients: [] });
  render(<NotificationlistPage companySelection={companySelection} menuList={[
    { id: 42, canView: 'Y', canEdit: 'N' }
  ]}/>);

  fireEvent.click(await screen.findByRole('button', { name: /Send Notification/ }));
  const dialog = await screen.findByRole('dialog', { name: 'Send Notification' });
  expect(await screen.findByText('You have view-only access and cannot send notifications.')).toBeTruthy();
  expect(dialog.querySelector('button[type="submit"]')).toBeNull();
});
