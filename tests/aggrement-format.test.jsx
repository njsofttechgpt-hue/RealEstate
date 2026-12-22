// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import AggrementFormat from '../src/sacchiAggrement/AggrementFormat.jsx';
import { getAgreementDetailsForPreview } from '../src/services/sacchidanandApi.js';

vi.mock('../src/services/sacchidanandApi.js', () => ({ getAgreementDetailsForPreview: vi.fn() }));

afterEach(() => { cleanup(); vi.clearAllMocks(); });

test.each([
  ['3', '17', 'mvr', 'DEED OF ALLOTMENT', 24, '90% of the total amount Rs.432000/-', 'you will have to pay Rs 3 - per year for amenities as per SQFT.'],
  ['4', '10', 'dream-city', 'DEED OF ALLOTMENT', 24, '3. Underground Sewage Pipeline.', 'boundary wall and fencing'],
  ['1', '24', 'masala', 'आवंटन का करार/बयनामा', 23, '40% रक्कम काटकर मिलेंगी|', 'बॅंक के 4% द.सा.द.शे.'],
  ['1', '1', 'standard', 'आवंटन का करार/बयनामा', 23, '200/- रुपये पेनॉल्टी प्रति माह शुल्क लगेगी', 'Amenties Services']
])('renders and prints the React %s / project %s agreement format', async (companyCode, projectCode, format, expectedText, leadingBreakCount, expectedClause, excludedClause) => {
  getAgreementDetailsForPreview.mockResolvedValue({ companyCode, details: {
    CPCODE: companyCode, PROJECT_CODE: projectCode, PROJECT_NAME: 'Test Project', NAME_DTL: 'Test Customer',
    AGE: '35', OCCUPATION: 'Business', AADHAR_NO: '123456789012', MOBILE_NO: '9876543210', ADDR: 'Nagpur',
    AGREEMENT_YEAR: '2026', MAUJA: 'Test Village', PHN: '22', TALUKA: 'Nagpur', DISTRICT: 'Nagpur',
    KHASARA: '12', PLOT_NO: 'A-1', AREA_SQ_FT: '600', RATE: '1000', TOTAL_COST: '600000',
    DOWN_PAYMENT: '120000', BALANCE_AMOUNT: '480000', EMI_AMOUNT: '8000', TENNURE: '60',
    AGREEMENT_DATE: '21/12/2026', AGREEMENT_MUDAT_DATE: '21/12/2029', TODAY_DATE: '21/12/2026', FOUTH_YEAR: '21/12/2030',
    EMI_START_DATE: '21/01/2027', EAST: 'Road', WEST: 'Plot 2', NORTH: 'Road', SOUTH: 'Plot 3'
  } });
  render(<AggrementFormat cpCode={companyCode} srno="51" formatType="Agreement" onClose={vi.fn()} />);

  const frame = await screen.findByTitle('Agreement preview');
  await waitFor(() => expect(frame.getAttribute('data-agreement-format')).toBe(format));
  const documentHtml = frame.getAttribute('srcdoc');
  expect(documentHtml).toContain(expectedText);
  expect(documentHtml).toContain('TEST CUSTOMER');
  expect(documentHtml).toContain('Test Project');
  expect(documentHtml).toContain(expectedClause);
  expect(documentHtml).not.toContain(excludedClause);
  expect(documentHtml).toContain('600000/- (Six Lakh Only)');
  const leadingBreaks = documentHtml.match(/<div id="GFG"[^>]*>((?:<br\/>)+)/);
  expect(leadingBreaks?.[1].match(/<br\/>/g)).toHaveLength(leadingBreakCount);
  expect(documentHtml).toContain('<br/><br/>');
  await waitFor(() => expect(screen.getByRole('button', { name: /Print Agreement/ }).disabled).toBe(false));
  frame.contentWindow.print = vi.fn();
  fireEvent.click(screen.getByRole('button', { name: /Print Agreement/ }));
  expect(frame.getAttribute('srcdoc')).toBe(documentHtml);
  expect(frame.contentWindow.print).toHaveBeenCalledOnce();
  expect(getAgreementDetailsForPreview).toHaveBeenCalledWith(companyCode, '51', expect.any(AbortSignal));
});
