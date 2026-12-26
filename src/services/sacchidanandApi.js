import { normalizeMenus } from '../utils/menuAccess.js';
// Shared backend URL. ReactWebAPI uses Bearer JWT; existing MVC chart endpoints remain unchanged.
let jwtToken = null; // Kept in memory for requests; shared browser storage restores it after a reload.
export const setJwtToken = token => { jwtToken = typeof token === 'string' && token.trim() ? token.trim() : null; };
export const getJwtToken = () => jwtToken;
const authorizedHeaders = (headers = {}) => ({ ...headers, ...(jwtToken ? { Authorization: `Bearer ${jwtToken}` } : {}) });
function getJwtExpiry(token) {
  try {
    const payload = token.split('.')[1];
    if (!payload) return null;
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=')));
    return Number.isFinite(Number(claims.exp)) ? Number(claims.exp) * 1000 : null;
  } catch {
    return null;
  }
}
export const vite_url = (import.meta.env.VITE_URL || 'https://idcard.njsofttech.in').replace(/\/+$/, '');
export const url = (path, params = {}) => `${vite_url}${path.startsWith('/') ? path : '/' + path}${Object.keys(params).length ? '?' + new URLSearchParams(params) : ''}`;

export function unpack(value) {
  let data = value;
  for (let i = 0; i < 3 && typeof data === 'string'; i++) {
    const trimmed = data.trim();
    if (trimmed.startsWith('<!') || /^<html/i.test(trimmed)) throw new Error('MVC returned an HTML page. Check your login/session and API base URL.');
    if (!trimmed) return [];
    try { data = JSON.parse(trimmed); } catch { return data; }
  }
  return data;
}
export async function getMvc(path, params, signal) {
  const response = await fetch(url(path, params), { credentials: 'include', signal, headers: authorizedHeaders({ Accept: 'application/json, text/plain;q=0.9, */*;q=0.1' }) });
  if (!response.ok) throw new Error(`MVC request failed (${response.status}): ${path}`);
  const content = await response.text();
  return unpack(content);
}
export async function getDashboardView(signal) {
  const response = await fetch(url('/Admin/Dashboard'), { credentials: 'include', signal, headers: authorizedHeaders() });
  if (!response.ok) throw new Error(`Cannot load dashboard permissions (${response.status})`);
  const html = await response.text();
  if (/\/Login\/Login/i.test(response.url)) throw new Error('Please sign in to the MVC application first.');
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const select = id => [...(doc.querySelector(`#${id}`)?.options || [])].map(x => ({ value: x.value, label: x.textContent.trim() }));
  // Transitional bridge: original Razor view scopes company/executive options for the user.
  // No HTML is injected into the React app; only select option text is extracted.
  const links = [...doc.querySelectorAll('a')].filter(a => a.querySelector('.serviceBox') && /^\/(?!\/)/.test(a.getAttribute('href') || '')).slice(0, 16).map(a => ({ name: a.textContent.trim(), href: a.getAttribute('href') }));
  return { companies: select('CPCODE'), executives: select('MEMB_CODE'), links };
}
export function getCompany() { return getMvc('/Admin/getCompnay'); }
export function getProjects(signal) { return getMvc('/Report/GetProjectDetailsList', {}, signal); }
export function getBusiness(projectCode, period, executiveCode, signal) {
  return getMvc('/Report/GetBusinessChartData', { id: '0', pc: projectCode, type: period, mc: executiveCode }, signal);
}
export function getPlotAvailability(projectCode, executiveCode, signal) {
  return getMvc('/Report/GetPlotsAvailabilityChartData', { id: '0', pc: projectCode, mc: executiveCode }, signal);
}
export async function changeCompany(cpCode, cpName) {
  const form = new FormData(); form.append('cpCode', cpCode); form.append('cpName', cpName);
  const response = await fetch(url('/Admin/changeCompnay'), { method: 'POST', body: form, credentials: 'include', headers: authorizedHeaders() });
  if (!response.ok) throw new Error(`Company change failed (${response.status})`);
  const result = unpack(await response.text());
  if (result?.ResponseCode !== 101) throw new Error(result?.ResponseMessage || 'Company change was rejected');
  return result;
}


// JWT login: ReactWebAPIController.AppLogin([FromForm] string username, [FromForm] string mpwd).
export async function appLogin(username, mpwd, signal) {
  const loginUrl = url(import.meta.env.VITE_LOGIN_PATH || '/ReactWebAPI/AppLogin');
  const body = new URLSearchParams({ username, mpwd });
  let response;
  try {
    response = await fetch(loginUrl, {
      method: 'POST', credentials: 'omit', body, signal,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8', 'Accept': 'application/json' }
    });
  } catch {
    throw new Error('Could not connect to the Sacchidanand server. Check VITE_URL, the API endpoint and browser CORS settings.');
  }
  if (response.status === 401) throw new Error('Invalid username or password.');
  if (!response.ok) throw new Error(`Login request failed (HTTP ${response.status}).`);
  let data;
  try { data = await response.json(); }
  catch { throw new Error('The login endpoint did not return JSON. Confirm VITE_LOGIN_PATH points to AppLogin.'); }
  if (!data?.uname || !data?.adcode) throw new Error('Login response did not contain the expected administrator information.');
  if (!data?.token || typeof data.token !== 'string') throw new Error('ReactWebAPI/AppLogin did not return a JWT token.');
  
  console.log('Login response:', data); // Debugging: log the entire login response for inspection. 
  const serverExpiresAt = Date.parse(data.expiresUtc);
  const tokenExpiresAt = getJwtExpiry(data.token);
  const expiresAt = Number.isFinite(serverExpiresAt)
    ? (tokenExpiresAt !== null ? Math.min(serverExpiresAt, tokenExpiresAt) : serverExpiresAt)
    : tokenExpiresAt;
  if (!expiresAt || expiresAt <= Date.now()) throw new Error('The login token has expired or has no valid expiration.');
  // The API decides each administrator's menus; do not substitute Velzon demo menus.
  const menuList = normalizeMenus(unpack(data.menuList ?? data.MenuList ?? []));
  const rawMenus = unpack(data.companyMenus ?? data.CompanyMenus ?? null);
  const companyMenus = rawMenus && typeof rawMenus === 'object' && !Array.isArray(rawMenus) ? Object.fromEntries(Object.entries(rawMenus).map(([code, menus]) => [code, normalizeMenus(unpack(menus))])) : null;
  const defaultCompanyCode = String(data.defaultCompanyCode ?? data.DefaultCompanyCode ?? data.rvcode ?? '');
  setJwtToken(data.token);
  return { adcode: String(data.adcode), uname: String(data.uname), name: String(data.name || data.uname), ttype: String(data.ttype || ''), rvcode: String(data.rvcode || ''), url: String(data.url || ''), menuList, companyMenus, defaultCompanyCode, jwtRequired: true, token: data.token, expiresAt };
}

// JWT API: GET /ReactWebAPI/getUserCompaniesDetails
// Response shape: { ResponseCode:101, Data:"[{\"CPCODE\":...,\"NAME\":...,\"FULL_NAME\":...}]" }
export async function getUserCompaniesDetails(signal) {
  if (!jwtToken) throw new Error('Please sign in before loading companies.');
  let response;
  try {
    response = await fetch(url('/ReactWebAPI/getUserCompaniesDetails'), {
      method: 'GET', credentials: 'omit', signal,
      headers: { Accept: 'application/json', Authorization: `Bearer ${jwtToken}` }
    });
  } catch {
    throw new Error('Could not load companies. Check the backend URL, HTTPS and CORS configuration.');
  }
  if (response.status === 401) {
    window.dispatchEvent(new Event('sacchi-session-expired'));
    throw new Error('Your login token has expired. Please sign in again.');
  }
  if (!response.ok) throw new Error(`Companies API returned HTTP ${response.status}.`);
  const payload = unpack(await response.text());
  const responseCode = payload?.ResponseCode ?? payload?.responseCode;
  if (responseCode != null && Number(responseCode) !== 101)
    throw new Error(payload?.ResponseMessage || payload?.responseMessage || 'Unable to load company data.');
  const rows = unpack(payload?.Data ?? payload?.data ?? payload);
  if (!Array.isArray(rows)) throw new Error('Company data must be a JSON array in the API Data field.');
  return rows.map(row => {
    const code = String(row.CPCODE ?? row.cpCode ?? row.cpcode ?? '').trim();
    const shortName = String(row.NAME ?? row.name ?? '').trim();
    const fullName = String(row.FULL_NAME ?? row.full_name ?? row.fullName ?? '').trim();
    return { code, shortName, fullName, name: fullName && shortName && fullName !== shortName ? `${shortName} (${fullName})` : (shortName || fullName || code) };
  }).filter(item => item.code);
}

// A bearer-token-only login has no MVC cookie session to log out from.
// Do not call /Login/Logout: it is the old cookie-authenticated MVC route.
export async function appLogout() { setJwtToken(null); }

// VR08: JWT-only Project Details APIs. These never call legacy MVC Razor actions.
async function projectRequest(path, { params = {}, method = 'GET', body, signal, responseType = 'json' } = {}) {
  const token = getJwtToken();
  if (!token) throw new Error('JWT session is missing. Please sign in again.');
  let response;
  try {
    response = await fetch(url(path, params), {
      method, body, signal, credentials: 'omit',
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}` }
    });
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw new Error('Could not reach the React API. Check VITE_URL and server CORS settings.');
  }
  if (response.status === 401) {
    window.dispatchEvent(new Event('sacchi-session-expired'));
    throw new Error('Session expired. Please sign in again.');
  }
  const responseBody = await response.text();
  if (responseType === 'text' && response.ok) return responseBody;
  let payload;
  try { payload = unpack(responseBody); }
  catch { throw new Error(`React API returned an invalid response (HTTP ${response.status}).`); }
  if (response.status === 403) throw new Error(payload?.message || 'You do not have permission for this company or page.');
  if (!response.ok || payload?.success === false)
    throw new Error(payload?.message || payload?.ResponseMessage || `React API error (HTTP ${response.status}).`);
  return payload;
}
export function projectData(value) {
  const result = unpack(value?.data ?? value?.Data ?? value);
  return result;
}
const companyDisplayRequests = new Map();
export function getCompanyDisplayDetails(cpCode) {
  const key = String(cpCode || '').trim();
  if (!key) return Promise.reject(new Error('Select a company to load its display details.'));
  if (!companyDisplayRequests.has(key)) {
    const request = projectRequest('/ReactWebAPI/GetCompanyDisplayDetails', { params: { cpCode: key } }).then(projectData);
    companyDisplayRequests.set(key, request);
    request.catch(() => { if (companyDisplayRequests.get(key) === request) companyDisplayRequests.delete(key); });
  }
  return companyDisplayRequests.get(key);
}
export function clearCompanyDisplayDetailsCache() { companyDisplayRequests.clear(); }
export function getTransactionPageData(cpCode, signal) { return projectRequest('/ReactWebAPI/GetTransactionPageData', { params: { cpCode }, signal }).then(projectData); }
export function getTransactionDetails(cpCode, type, code, signal) { return projectRequest('/ReactWebAPI/GetTransactionDetails', { params: { cpCode, type, code }, signal }).then(projectData); }
export function saveTransaction(form, signal) { const body = new URLSearchParams(form); return projectRequest('/ReactWebAPI/SaveTransaction', { method: 'POST', body, signal }); }
export function sendTransactionSms(cpCode, srno, signal) {
  const body = new URLSearchParams({ cpCode, srno });
  return projectRequest('/ReactWebAPI/SendTransactionSms', { method: 'POST', body, signal });
}
export function transferTransactions(cpCode, soldSrnoFrom, soldSrnoTo, signal) {
  const body = new URLSearchParams({ cpCode, SOLD_SRNO_FROM: soldSrnoFrom, SOLD_SRNO_TO: soldSrnoTo });
  return projectRequest('/ReactWebAPI/TransferTransaction', { method: 'POST', body, signal });
}
export function deleteTransaction(cpCode, srno, type, signal) { const body = new URLSearchParams({ cpCode, srno, type }); return projectRequest('/ReactWebAPI/DeleteTransaction', { method: 'POST', body, signal }); }
export function getCustomerStatementPageData(cpCode, signal) { return projectRequest('/ReactWebAPI/GetCustomerStatementPageData', { params: { cpCode }, signal }).then(projectData); }
export function getCustomerStatement(cpCode, type, projectCode, srno = '0', signal) { return projectRequest('/ReactWebAPI/GetCustomerStatement', { params: { cpCode, type, projectCode, srno }, signal }).then(projectData); }
export function getCustomerStatementInitialSelection(cpCode, srno, signal) { return projectRequest('/ReactWebAPI/GetCustomerStatementInitialSelection', { params: { cpCode, srno }, signal }).then(projectData); }
export function getFollowUpPageData(cpCode, signal) { return projectRequest('/ReactWebAPI/GetFollowUpPageData', { params: { cpCode }, signal }).then(projectData); }
export function getFollowUpRows(cpCode, type, projectCode, period, signal) { return projectRequest('/ReactWebAPI/GetFollowUpRows', { params: { cpCode, type, projectCode, period }, signal }).then(projectData); }
export function getFollowUpDetails(cpCode, srno, signal) { return projectRequest('/ReactWebAPI/GetFollowUpDetails', { params: { cpCode, srno }, signal }).then(projectData); }
export function saveFollowUp(srno, remark, date, signal) { const body = new URLSearchParams({ srno, remark, date }); return projectRequest('/ReactWebAPI/SaveFollowUp', { method: 'POST', body, signal }); }
export function getBookingDetails(cpCode, search = '', flag = 'N', signal) { return projectRequest('/ReactWebAPI/GetBookingDetailsReport', { params: { cpCode, search, flag }, signal }).then(projectData); }
export function approveBooking(cpCode, bookingId, remark, signal) { const body = new URLSearchParams({ cpCode, bookingId, remark }); return projectRequest('/ReactWebAPI/ApproveBooking', { method: 'POST', body, signal }); }
export function getEmiPaidUnpaidDetails(cpCode, count, signal) { return projectRequest('/ReactWebAPI/GetEmiPaidUnpaidDetails', { params: { cpCode, count }, signal }).then(projectData); }
export function getFollowUpReportDetails(cpCode, date, search, signal) { return projectRequest('/ReactWebAPI/GetFollowUpReportDetails', { params: { cpCode, date, search }, signal }).then(projectData); }
export function changePassword(oldPassword, newPassword, confirmPassword, signal) { const body = new URLSearchParams({ oldPassword, newPassword, confirmPassword }); return projectRequest('/ReactWebAPI/ChangePassword', { method: 'POST', body, signal }); }
 export function getUploadBannerDetails(cpCode, signal) {
  return projectRequest('/ReactWebAPI/GetUploadBannerDetails', { params: { cpCode }, signal }).then(projectData);
}
export function saveUploadBanner(formData, signal) {
  return projectRequest('/ReactWebAPI/SaveUploadBanner', { method: 'POST', body: formData, signal });
}
export function inactiveUploadBanner(cpCode, srno, signal) {
  const body = new FormData();
  body.append('cpCode', cpCode);
  body.append('srno', srno);
  return projectRequest('/ReactWebAPI/InactiveUploadBanner', { method: 'POST', body, signal });
}
export function getAgreementUploadDetails(cpCode, code = '1', signal) { return projectRequest('/ReactWebAPI/GetAgreementUploadDetails', { params: { cpCode, code }, signal }).then(projectData); }
export function getAgreementUploadImages(cpCode, srno, signal) { return projectRequest('/ReactWebAPI/GetAgreementUploadImages', { params: { cpCode, srno }, signal }).then(projectData); }
export function getAgreementUploadPreview(cpCode, srno, signal) { return projectRequest('/ReactWebAPI/GetAgreementUploadPreview', { params: { cpCode, srno }, signal, responseType: 'text' }); }
export function saveAgreementUploadImage(form, signal) { return projectRequest('/ReactWebAPI/SaveAgreementUploadImage', { method: 'POST', body: form, signal }); }
export function deleteAgreementUploadImage(cpCode, srno, itemCode, signal) { const body = new URLSearchParams({ cpCode, srno, itemCode }); return projectRequest('/ReactWebAPI/DeleteAgreementUploadImage', { method: 'POST', body, signal }); }
export function getUploadDocumentPageData(cpCode, signal) { return projectRequest('/ReactWebAPI/GetUploadDocumentPageData', { params: { cpCode }, signal }).then(projectData); }
export function getUploadDocumentReport(cpCode, filters = {}, signal) { return projectRequest('/ReactWebAPI/GetUploadDocumentReport', { params: { cpCode, ...filters }, signal }).then(projectData); }
export function saveUploadDocument(form, signal) { return projectRequest('/ReactWebAPI/SaveUploadDocument', { method: 'POST', body: form, signal }); }
export function deleteUploadDocument(cpCode, srno, signal) { const body = new URLSearchParams({ cpCode, srno }); return projectRequest('/ReactWebAPI/DeleteUploadDocument', { method: 'POST', body, signal }); }
export function getBookingPaymentStatusPageData(cpCode, filters = {}, signal) { return projectRequest('/ReactWebAPI/GetBookingPaymentStatusPageData', { params: { cpCode, ...filters }, signal }).then(projectData); }
export function getAddUserPageData(cpCode, id = '0', signal) { return projectRequest('/ReactWebAPI/GetAddUserPageData', { params: { cpCode, id }, signal }).then(projectData); }
export function getAdminUserList(signal) { return projectRequest('/ReactWebAPI/GetAdminUserList', { signal }).then(projectData); }
export function saveAdminUser(cpCode, form, signal) { const body = new FormData(); body.append('cpCode', cpCode); for (const [key, value] of Object.entries(form)) { if (Array.isArray(value)) value.forEach(item => body.append(key, item)); else body.append(key, String(value ?? '')); } return projectRequest('/ReactWebAPI/SaveAdminUser', { method: 'POST', body, signal }); }
export function getCollectionPageData(cpCode, signal) { return projectRequest('/ReactWebAPI/GetCollectionPageData', { params: { cpCode }, signal }).then(projectData); }
export function getCollectionStatement(cpCode, filters, signal) { return projectRequest('/ReactWebAPI/GetCollectionStatement', { params: { cpCode, ...filters }, signal }).then(projectData); }
export function getPaymentReceipt(cpCode, srno, signal) { return projectRequest('/ReactWebAPI/GetPaymentReceipt', { params: { cpCode, srno }, signal }).then(projectData); }
export function getExecutiveDetails(cpCode, signal) { return projectRequest('/ReactWebAPI/GetExecutiveDetails', { params: { cpCode }, signal }).then(projectData); }
export function getSaleAgentCommissionPageData(cpCode, signal) { return projectRequest('/ReactWebAPI/GetSaleAgentCommissionPageData', { params: { cpCode }, signal }).then(projectData); }
export function getFranchiseList(cpCode, menuId, signal) {
  return projectRequest('/ReactWebAPI/GetFranchiseList', { params: { cpCode, menuId }, signal }).then(projectData);
}
export function getSaleFranchiseCommissionStatement(cpCode, branchCode, fdate, tdate, signal) {
  return projectRequest('/ReactWebAPI/GetSaleFranchiseCommissionStatement', { params: { cpCode, branchCode, fdate, tdate }, signal }).then(projectData);
}
export function getFranchiseCustomerPlotPageData(cpCode, signal) { return projectRequest('/ReactWebAPI/GetFranchiseCustomerPlotPageData', { params: { cpCode }, signal }).then(projectData); }
export function getFranchiseCustomerPlotReport(cpCode, branchCode, signal) { return projectRequest('/ReactWebAPI/GetFranchiseCustomerPlotReport', { params: { cpCode, branchCode }, signal }).then(projectData); }
export function getFranchiseCommissionStatement(cpCode, fdate, tdate, signal) { return projectRequest('/ReactWebAPI/GetFranchiseCommissionStatement', { params: { cpCode, fdate, tdate }, signal }).then(projectData); }
export function getFranchiseCustomerDetailsPageData(cpCode, signal) { return projectRequest('/ReactWebAPI/GetFranchiseCustomerDetailsPageData', { params: { cpCode }, signal }).then(projectData); }
export function getFranchiseCustomerDetails(cpCode, branchCode, search, signal) { return projectRequest('/ReactWebAPI/GetFranchiseCustomerDetails', { params: { cpCode, branchCode, search }, signal }).then(projectData); }
export function getFranchiseCustomerInfo(cpCode, branchCode, srno, customerCode, signal) { return projectRequest('/ReactWebAPI/GetFranchiseCustomerInfo', { params: { cpCode, branchCode, srno, customerCode }, signal }).then(projectData); }
export function getFranchisePlotInfo(cpCode, branchCode, srno, signal) { return projectRequest('/ReactWebAPI/GetFranchisePlotInfo', { params: { cpCode, branchCode, srno }, signal }).then(projectData); }
export function getFranchiseAgreementPreview(cpCode, branchCode, srno, signal) { return projectRequest('/ReactWebAPI/GetFranchiseAgreementPreview', { params: { cpCode, branchCode, srno }, signal, responseType: 'text' }); }
export function getFranchiseMasterPageData(cpCode, signal) { return projectRequest('/ReactWebAPI/GetFranchiseMasterPageData', { params: { cpCode }, signal }).then(projectData); }
export function getFranchiseByCode(cpCode, branchCode, signal) { return projectRequest('/ReactWebAPI/GetFranchiseByCode', { params: { cpCode, branchCode }, signal }).then(projectData); }
export function saveFranchise(form, signal) { const body = new URLSearchParams(form); return projectRequest('/ReactWebAPI/SaveFranchise', { method: 'POST', body, signal }); }
export function getSaleAgentCommissionStatement(cpCode, memberCode, fdate, tdate, signal) { return projectRequest('/ReactWebAPI/GetSaleAgentCommissionStatement', { params: { cpCode, memberCode, fdate, tdate }, signal }).then(projectData); }
export function getSaleAgentCommission2PageData(cpCode, signal) { return projectRequest('/ReactWebAPI/GetSaleAgentCommission2PageData', { params: { cpCode }, signal }).then(projectData); }
export function getSaleAgentCommission2Details(cpCode, memberCode, signal) { return projectRequest('/ReactWebAPI/GetSaleAgentCommission2Details', { params: { cpCode, memberCode }, signal }).then(projectData); }
export function getExecutiveCommissionStatement(cpCode, fdate, tdate, signal) { return projectRequest('/ReactWebAPI/GetExecutiveCommissionStatement', { params: { cpCode, fdate, tdate }, signal }).then(projectData); }
export function getPlotHoldPageData(cpCode, signal) { return projectRequest('/ReactWebAPI/GetPlotHoldPageData', { params: { cpCode }, signal }).then(projectData); }
export function getPlotHoldProjectData(cpCode, projectCode, type, signal) { return projectRequest('/ReactWebAPI/GetPlotHoldProjectData', { params: { cpCode, projectCode, type }, signal }).then(projectData); }
export function changePlotHoldStatus(cpCode, projectCode, srno, status, signal) { const body = new URLSearchParams({ cpCode, projectCode, srno, status }); return projectRequest('/ReactWebAPI/ChangePlotHoldStatus', { method: 'POST', body, signal }); }
export function getReplaceChainPageData(cpCode, signal) { return projectRequest('/ReactWebAPI/GetReplaceChainPageData', { params: { cpCode }, signal }).then(projectData); }
export function lookupReplaceChainExecutive(cpCode, username, signal) { return projectRequest('/ReactWebAPI/LookupReplaceChainExecutive', { params: { cpCode, username }, signal }).then(projectData); }
export function saveReplaceChain(cpCode, memberCode, replaceMemberCode, signal) { const body = new URLSearchParams({ cpCode, memberCode, replaceMemberCode }); return projectRequest('/ReactWebAPI/SaveReplaceChain', { method: 'POST', body, signal }); }
export function inactiveReplaceChain(cpCode, srno, signal) { const body = new URLSearchParams({ cpCode, srno }); return projectRequest('/ReactWebAPI/InactiveReplaceChain', { method: 'POST', body, signal }); }
export function getExecutiveAdvancePageData(cpCode, signal) { return projectRequest('/ReactWebAPI/GetExecutiveAdvancePageData', { params: { cpCode }, signal }).then(projectData); }
export function getExecutiveAdvanceReport(cpCode, fdate, tdate, memberCode, signal) { return projectRequest('/ReactWebAPI/GetExecutiveAdvanceReport', { params: { cpCode, fdate, tdate, memberCode }, signal }).then(projectData); }
export function getCustomerDueSummaryPageData(cpCode, signal) { return projectRequest('/ReactWebAPI/GetCustomerDueSummaryPageData', { params: { cpCode }, signal }).then(projectData); }
export function getLastMonthDuePageData(cpCode, signal) { return projectRequest('/ReactWebAPI/GetLastMonthDuePageData', { params: { cpCode }, signal }).then(projectData); }
export function getLastMonthDueReport(cpCode, memberCode, fromDate, toDate, signal) { return projectRequest('/ReactWebAPI/GetLastMonthDueReport', { params: { cpCode, memberCode, fromDate, toDate }, signal }).then(projectData); }
export function getEventManagementData(cpCode, signal) { return projectRequest('/ReactWebAPI/GetEventManagementData', { params: { cpCode }, signal }).then(projectData); }
export function saveEvent(form, signal) { return projectRequest('/ReactWebAPI/SaveEvent', { method: 'POST', body: form, signal }); }
export function getEventRegistrationReport(cpCode, eventCode, status, signal) { return projectRequest('/ReactWebAPI/GetEventRegistrationReport', { params: { cpCode, eventCode, status }, signal }).then(projectData); }
export function updateEventRegistrationStatus(cpCode, srno, status, signal) { const body = new URLSearchParams({ cpCode, srno, status }); return projectRequest('/ReactWebAPI/UpdateEventRegistrationStatus', { method: 'POST', body, signal }); }
export function getEnquiryList(cpCode, signal) { return projectRequest('/ReactWebAPI/GetEnquiryList', { params: { cpCode }, signal }).then(projectData); }
export function saveEnquiry(form, signal) { return projectRequest('/ReactWebAPI/SaveEnquiry', { method: 'POST', body: new URLSearchParams(form), signal }); }
export function getCustomerDueSummary(cpCode, projectCode, memberCode, signal) { return projectRequest('/ReactWebAPI/GetCustomerDueSummary', { params: { cpCode, projectCode, memberCode }, signal }).then(projectData); }
export function sendCustomerDueReminder(cpCode, srno, projectCode, signal) { const body = new URLSearchParams({ cpCode, srno, projectCode }); return projectRequest('/ReactWebAPI/SendCustomerDueReminder', { method: 'POST', body, signal }); }
export function getNotificationPageData(cpCode, signal) { return projectRequest('/ReactWebAPI/GetNotificationPageData', { params: { cpCode }, signal }).then(projectData); }
export function getNotificationReport(cpCode, fromDate, toDate, signal) { return projectRequest('/ReactWebAPI/GetNotificationReport', { params: { cpCode, fromDate, toDate }, signal }).then(value => { const rows = projectData(value); if (!Array.isArray(rows)) throw new Error('Notification report API did not return a list.'); return rows; }); }
export function sendAdminNotification(form, signal) { return projectRequest('/ReactWebAPI/SendAdminNotification', { method: 'POST', body: form, signal }); }
export function getSendSmsWhatsAppPageData(cpCode, signal) { return projectRequest('/ReactWebAPI/GetSendSmsWhatsAppPageData', { params: { cpCode }, signal }).then(projectData); }
export function startWhatsAppBatch(form, signal) { return projectRequest('/ReactWebAPI/StartWhatsAppBatch', { method: 'POST', body: form, signal }); }
export function getActiveWhatsAppBatch(cpCode, signal) { return projectRequest('/ReactWebAPI/GetActiveWhatsAppBatch', { params: { cpCode }, signal }).then(projectData); }
export function getWhatsAppBatchStatus(cpCode, batchId, signal) { return projectRequest('/ReactWebAPI/GetWhatsAppBatchStatus', { params: { cpCode, batchId }, signal }).then(projectData); }
export function processNextWhatsAppBatch(cpCode, batchId, signal) { const body = new FormData(); body.append('cpCode', cpCode); body.append('batchId', batchId); return projectRequest('/ReactWebAPI/ProcessNextWhatsAppBatch', { method: 'POST', body, signal }).then(projectData); }
export function getProjectPageData(cpCode, signal) {
  return projectRequest('/ReactWebAPI/GetProjectPageData', { params: { cpCode }, signal }).then(projectData);
}
export function getProjectDetails(cpCode, signal) {
  return projectRequest('/ReactWebAPI/GetProjectDetails', { params: { cpCode }, signal }).then(value => {
    const rows = projectData(value); if (!Array.isArray(rows)) throw new Error('Project list API did not return an array.');
    return rows;
  });
}
export function getProjectBySrno(cpCode, srno, signal) {
  return projectRequest('/ReactWebAPI/GetProjectBySrno', { params: { cpCode, srno }, signal }).then(projectData);
}
export function saveProject(formData, signal) {
  return projectRequest('/ReactWebAPI/SaveProject', { method: 'POST', body: formData, signal });
}
export function getCreateExecutivePageData(cpCode, memberCode = '0', signal) {
  return projectRequest('/ReactWebAPI/GetCreateExecutivePageData', { params: { cpCode, memberCode }, signal }).then(projectData);
}
export function lookupExecutiveMobile(cpCode, mobileNo, signal) {
  return projectRequest('/ReactWebAPI/LookupExecutiveMobile', { params: { cpCode, mobileNo }, signal }).then(projectData);
}
export function getExecutiveDownline(cpCode, memberCode, signal) {
  return projectRequest('/ReactWebAPI/GetExecutiveDownline', { params: { cpCode, memberCode }, signal }).then(projectData);
}
export function getExecutiveRegistrationReport(cpCode, { fdate = '', tdate = '', search = '', topLeader = false } = {}, signal) {
  return projectRequest('/ReactWebAPI/GetExecutiveRegistrationReport', { params: { cpCode, fdate, tdate, search, topLeader }, signal }).then(value => {
    const rows = projectData(value);
    if (!Array.isArray(rows)) throw new Error('Executive registration report API did not return an array.');
    return rows;
  });
}
export function getAgreementExecutiveReport(cpCode, { projectCode = '0', search = '', status = 'N' } = {}, signal) {
  return projectRequest('/ReactWebAPI/GetAgreementExecutiveReport', { params: { cpCode, projectCode, search, status }, signal }).then(value => {
    const rows = projectData(value);
    if (!Array.isArray(rows)) throw new Error('Customer entry report API did not return an array.');
    return rows;
  });
}
export function getPlotOrderDetailsPageData(cpCode, { projectCode = '0', type = 'Agreement', fdate = '', tdate = '' } = {}, signal) {
  return projectRequest('/ReactWebAPI/GetPlotOrderDetailsPageData', { params: { cpCode, projectCode, type, fdate, tdate }, signal }).then(value => {
    const data = projectData(value);
    if (!Array.isArray(data?.projects) || !Array.isArray(data?.rows)) throw new Error('Plot Order Details API returned incomplete data.');
    return data;
  });
}
export function getPlotAreaDetails(cpCode, signal) {
  return projectRequest('/ReactWebAPI/GetPlotAreaDetails', { params: { cpCode }, signal }).then(value => {
    const rows = projectData(value);
    if (!Array.isArray(rows)) throw new Error('Plot Area Details API did not return a list.');
    return rows;
  });
}
export function getExecutiveRegisterReport(fdate = '', tdate = '', status = 'N', signal) {
  return projectRequest('/ReactWebAPI/GetExecutiveRegisterReport', { params: { fdate, tdate, status }, signal }).then(projectData);
}
export function updateExecutiveRegisterStatus(srno, decision, signal) {
  const body = new URLSearchParams({ srno: String(srno), decision });
  return projectRequest('/ReactWebAPI/UpdateExecutiveRegisterStatus', { method: 'POST', body, signal });
}
export function getCustomerRegisterReport(fdate = '', tdate = '', status = 'N', signal) {
  return projectRequest('/ReactWebAPI/GetCustomerRegisterReport', { params: { fdate, tdate, status }, signal }).then(projectData);
}
export function updateCustomerRegisterStatus(srno, decision, signal) {
  const body = new URLSearchParams({ srno: String(srno), decision });
  return projectRequest('/ReactWebAPI/UpdateCustomerRegisterStatus', { method: 'POST', body, signal });
}
export function getTokenReceiptReport(signal) {
  return projectRequest('/ReactWebAPI/GetTokenReceiptReport', { signal }).then(projectData);
}
export function getTokenReceiptList(fdate = '', tdate = '', membCode = '', flag = '', signal) {
  return projectRequest('/ReactWebAPI/GetTokenReceiptList', { params: { fdate, tdate, membCode, flag }, signal }).then(projectData);
}
export function updateTokenReceiptStatus(srno, flag, signal) {
  const body = new URLSearchParams({ srno: String(srno), flag });
  return projectRequest('/ReactWebAPI/UpdateTokenReceiptStatus', { method: 'POST', body, signal });
}
export function getTokenOrderDetailsPageData(cpCode, { projectCode = '0', type = 'N' } = {}, signal) {
  return projectRequest('/ReactWebAPI/GetTokenOrderDetailsPageData', { params: { cpCode, projectCode, type }, signal }).then(value => {
    const data = projectData(value);
    if (!Array.isArray(data?.projects) || !Array.isArray(data?.rows)) throw new Error('Token Details API returned incomplete data.');
    return data;
  });
}
export function getTokenOrderPageData(cpCode, signal) {
  return projectRequest('/ReactWebAPI/GetTokenOrderPageData', { params: { cpCode }, signal }).then(value => {
    const data = projectData(value);
    if (!Array.isArray(data?.projects) || !Array.isArray(data?.statuses) || !Array.isArray(data?.groups) || !Array.isArray(data?.customers)) throw new Error('Token Order API returned incomplete master data.');
    return data;
  });
}
export function getTokenOrderDetails(cpCode, srno, signal) {
  return projectRequest('/ReactWebAPI/GetTokenOrderDetails', { params: { cpCode, srno }, signal }).then(projectData);
}
export function getTokenOrderPlots(cpCode, projectCode, signal) {
  return projectRequest('/ReactWebAPI/GetTokenOrderPlots', { params: { cpCode, projectCode }, signal }).then(value => {
    const rows = projectData(value);
    if (!Array.isArray(rows)) throw new Error('Token Order plot list did not return an array.');
    return rows;
  });
}
export function getTokenOrderPlotDetails(cpCode, projectCode, plotSrno, orderSrno = '0', signal) {
  return projectRequest('/ReactWebAPI/GetTokenOrderPlotDetails', { params: { cpCode, projectCode, plotSrno, orderSrno }, signal }).then(projectData);
}
export function saveTokenOrder(cpCode, formData, signal) {
  formData.append('cpCode', cpCode);
  return projectRequest('/ReactWebAPI/SaveTokenOrder', { method: 'POST', body: formData, signal });
}
export function deleteTokenOrder(cpCode, srno, signal) {
  const body = new FormData(); body.append('cpCode', cpCode); body.append('srno', srno);
  return projectRequest('/ReactWebAPI/DeleteTokenOrder', { method: 'POST', body, signal });
}
export function sendTokenOrderSms(cpCode, formData, signal) {
  formData.append('cpCode', cpCode);
  return projectRequest('/ReactWebAPI/SendTokenOrderSms', { method: 'POST', body: formData, signal });
}
export function getGroupDetailsPageData(cpCode, signal) {
  return projectRequest('/ReactWebAPI/GetGroupDetailsPageData', { params: { cpCode }, signal }).then(value => {
    const rows = projectData(value);
    if (!Array.isArray(rows)) throw new Error('Group Details API did not return an array.');
    return rows;
  });
}
export function getGroupDetails(cpCode, groupCode, signal) {
  return projectRequest('/ReactWebAPI/GetGroupDetails', { params: { cpCode, groupCode }, signal }).then(projectData);
}
export function saveGroupDetails(cpCode, formData, signal) {
  formData.append('cpCode', cpCode);
  return projectRequest('/ReactWebAPI/SaveGroupDetails', { method: 'POST', body: formData, signal });
}
export function getCustomerEntryPageData(cpCode, signal) {
  return projectRequest('/ReactWebAPI/GetCustomerEntryPageData', { params: { cpCode }, signal }).then(projectData);
}
export function getCustomerDetailsReport(cpCode, { fdate = '', tdate = '', search = '' } = {}, signal) {
  return projectRequest('/ReactWebAPI/GetCustomerDetailsReport', { params: { cpCode, fdate, tdate, search }, signal }).then(value => {
    const rows = projectData(value);
    if (!Array.isArray(rows)) throw new Error('Customer Details API did not return an array.');
    return rows;
  });
}
export function getCustomerPlotDetails(cpCode, srno, signal) {
  return projectRequest('/ReactWebAPI/GetCustomerPlotDetails', { params: { cpCode, srno }, signal }).then(projectData);
}
export function getCustomerEntryDetails(cpCode, srno, customerCode, signal) {
  return projectRequest('/ReactWebAPI/GetCustomerEntryDetails', { params: { cpCode, srno, customerCode }, signal }).then(projectData);
}
export function checkCustomerEntryMobile(cpCode, srno, customerCode, mobileNo, signal) {
  return projectRequest('/ReactWebAPI/CheckCustomerEntryMobile', { params: { cpCode, srno, customerCode, mobileNo }, signal }).then(projectData);
}
export function checkCustomerEntryAadhar(cpCode, srno, customerCode, aadharNo, signal) {
  return projectRequest('/ReactWebAPI/CheckCustomerEntryAadhar', { params: { cpCode, srno, customerCode, aadharNo }, signal }).then(projectData);
}
export function saveCustomerEntry(cpCode, formData, signal) {
  formData.append('cpCode', cpCode);
  return projectRequest('/ReactWebAPI/SaveCustomerEntry', { method: 'POST', body: formData, signal });
}
export function getCustomerCreationPageData(cpCode, signal) {
  return projectRequest('/ReactWebAPI/GetCustomerCreationPageData', { params: { cpCode }, signal }).then(projectData);
}
export function getCustomerCreationCustomer(cpCode, customerCode, signal) {
  return projectRequest('/ReactWebAPI/GetCustomerCreationCustomer', { params: { cpCode, customerCode }, signal }).then(projectData);
}
export function checkCustomerCreationMobile(cpCode, customerCode, mobileNo, signal) {
  return projectRequest('/ReactWebAPI/CheckCustomerCreationMobile', { params: { cpCode, customerCode, mobileNo }, signal }).then(projectData);
}
export function saveCustomerCreationCustomer(cpCode, formData, signal) {
  formData.append('cpCode', cpCode);
  return projectRequest('/ReactWebAPI/SaveCustomerCreationCustomer', { method: 'POST', body: formData, signal });
}
export function getCustomerCreationSaleOrder(cpCode, srno, saleType = '', signal) {
  return projectRequest('/ReactWebAPI/GetCustomerCreationSaleOrder', { params: { cpCode, srno, saleType }, signal }).then(projectData);
}
export function getCustomerCreationPlots(cpCode, projectCode, signal) {
  return projectRequest('/ReactWebAPI/GetCustomerCreationPlots', { params: { cpCode, projectCode }, signal }).then(projectData);
}
export function getCustomerCreationPlotDetails(cpCode, projectCode, plotSrno, orderSrno = '0', signal) {
  return projectRequest('/ReactWebAPI/GetCustomerCreationPlotDetails', { params: { cpCode, projectCode, plotSrno, orderSrno }, signal }).then(projectData);
}
export function saveCustomerCreationSaleOrder(cpCode, formData, signal) {
  formData.append('cpCode', cpCode);
  return projectRequest('/ReactWebAPI/SaveCustomerCreationSaleOrder', { method: 'POST', body: formData, signal });
}
export function getAgreementPlotDetails(cpCode, srno, signal) {
  return projectRequest('/ReactWebAPI/GetAgreementPlotDetails', { params: { cpCode, srno }, signal }).then(projectData);
}
export function getAgreementExecutivePageData(cpCode, srno, memberCode = '', type = 'N', signal) {
  return projectRequest('/ReactWebAPI/GetAgreementExecutivePageData', { params: { cpCode, srno, memberCode, type }, signal }).then(projectData);
}
export function saveAgreementExecutive(form, signal) {
  return projectRequest('/ReactWebAPI/SaveAgreementExecutive', { method: 'POST', body: new Blob([JSON.stringify(form)], { type: 'application/json' }), signal });
}
export function getAgreementDetailsForPreview(cpCode, srno, signal) {
  return projectRequest('/ReactWebAPI/GetAgreementDetailsForPreview', { params: { cpCode, srno }, signal }).then(projectData);
}
export function getRegistrationDownline(cpCode, memberCode, topLeader = false, signal) {
  return projectRequest('/ReactWebAPI/GetRegistrationDownline', { params: { cpCode, memberCode, topLeader }, signal }).then(projectData);
}
export function saveExecutive(formData, signal) {
  return projectRequest('/ReactWebAPI/SaveExecutive', { method: 'POST', body: formData, signal });
}
export function getCompanyBanks(cpCode, signal) {
  return projectRequest('/ReactWebAPI/GetCompanyBanks', { params: { cpCode }, signal }).then(value => {
    const rows = projectData(value);
    if (!Array.isArray(rows)) throw new Error('Company bank API did not return an array.');
    return rows;
  });
}
export function getCompanyBankBySrno(cpCode, srno, signal) {
  return projectRequest('/ReactWebAPI/GetCompanyBankBySrno', { params: { cpCode, srno }, signal }).then(projectData);
}
export function saveCompanyBank(formData, signal) {
  return projectRequest('/ReactWebAPI/SaveCompanyBank', { method: 'POST', body: formData, signal });
}
export function updateCompanyBankStatus(cpCode, srno, flag, signal) {
  const body = new FormData();
  body.append('cpCode', cpCode); body.append('srno', srno); body.append('flag', flag);
  return projectRequest('/ReactWebAPI/UpdateCompanyBankStatus', { method: 'POST', body, signal });
}

export function getDashboardPageData(cpCode, signal) {
  return projectRequest('/ReactWebAPI/GetDashboardPageData', { params: { cpCode }, signal }).then(projectData);
}
export function getDashboardData(cpCode, projectCode, executiveCode, period, signal) {
  return projectRequest('/ReactWebAPI/GetDashboardData', { params: { cpCode, projectCode, executiveCode, period }, signal }).then(projectData);
}
export function getPlotPageData(cpCode, signal) {
  return projectRequest('/ReactWebAPI/GetPlotPageData', { params: { cpCode }, signal }).then(projectData);
}
export function getPlotData(cpCode, projectCode, type, signal) {
  return projectRequest('/ReactWebAPI/GetPlotData', { params: { cpCode, projectCode, type }, signal }).then(projectData);
}
export function getPlotBySrno(cpCode, projectCode, srno, signal) {
  return projectRequest('/ReactWebAPI/GetPlotBySrno', { params: { cpCode, projectCode, srno }, signal }).then(projectData);
}
export function savePlot(formData, signal) {
  return projectRequest('/ReactWebAPI/SavePlot', { method: 'POST', body: formData, signal });
}
export function getSoldPlotHover(cpCode, projectCode, srno, signal) {
  return projectRequest('/ReactWebAPI/GetSoldPlotHover', { params: { cpCode, projectCode, srno }, signal });
}
