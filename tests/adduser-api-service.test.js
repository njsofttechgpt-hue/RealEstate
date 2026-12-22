import { afterEach, expect, test, vi } from 'vitest';
import { saveAdminUser, setJwtToken } from '../src/services/sacchidanandApi.js';

afterEach(() => { setJwtToken(null); vi.unstubAllGlobals(); });

test('Save Admin User posts CPCODE and repeated company/menu fields to the authenticated API', async () => {
  let request;
  vi.stubGlobal('fetch', vi.fn(async (_url, options) => {
    request = options;
    return { ok: true, status: 200, text: async () => JSON.stringify({ success: true, message: 'User added successfully' }) };
  }));
  setJwtToken('test-token');
  const result = await saveAdminUser('2', { FULL_NAME: 'Test User', CPCODES: ['2', '3'], MENU_ID: ['24', '50'], VIEW_50: 'on' });
  expect(request.method).toBe('POST');
  expect(request.headers.Authorization).toBe('Bearer test-token');
  expect(request.body.get('cpCode')).toBe('2');
  expect(request.body.getAll('CPCODES')).toEqual(['2', '3']);
  expect(request.body.getAll('MENU_ID')).toEqual(['24', '50']);
  expect(request.body.get('VIEW_50')).toBe('on');
  expect(result.message).toBe('User added successfully');
});
