// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { confirmAction, showLoadingAlert } from '../src/utils/confirmation.js';

afterEach(() => {
  delete window.Swal;
});

test('confirmation uses the shared SweetAlert question dialog', async () => {
  window.Swal = { fire: vi.fn().mockResolvedValue({ isConfirmed: true }) };

  await expect(confirmAction('Save this record?')).resolves.toBe(true);
  expect(window.Swal.fire).toHaveBeenCalledWith(expect.objectContaining({
    title: 'Are you sure?',
    text: 'Save this record?',
    icon: 'question',
    showCancelButton: true,
    confirmButtonText: 'Yes, Save',
    cancelButtonText: 'Cancel'
  }));
});

test('loading alert shows the spinner and can be closed', () => {
  window.Swal = { fire: vi.fn(), showLoading: vi.fn(), close: vi.fn() };

  const close = showLoadingAlert('Uploading...', 'Please wait while files upload.');
  const options = window.Swal.fire.mock.calls[0][0];
  options.didOpen();
  close();

  expect(options.allowOutsideClick).toBe(false);
  expect(options.allowEscapeKey).toBe(false);
  expect(window.Swal.showLoading).toHaveBeenCalledOnce();
  expect(window.Swal.close).toHaveBeenCalledOnce();
});
