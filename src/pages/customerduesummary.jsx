import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useToastState } from '../utils/toastState.js';
import SearchableSelect from '../components/SearchableSelect.jsx';
import { getPagePermission } from '../services/pagePermission.js';
import { getCustomerDueSummary, getCustomerDueSummaryPageData, sendCustomerDueReminder } from '../services/sacchidanandApi.js';
import { toExecutiveOptions } from '../utils/executiveOptions.js';
import { companyMetadata } from './franchiseReportUtils.js';
import { showToast } from '../components/ToastNotifications.jsx';
import { confirmAction, showLoadingAlert } from '../utils/confirmation.js';
import PageHeading from '../components/PageHeading.jsx';

export const menuId = 48;
const text = value => value == null ? '' : String(value);
const normalize = row => Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key.toUpperCase(), value]));
const amount = value => {
  const parsed = Number(text(value).replace(/[₹,\s]/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
};
const reportNumber = value => (Math.round((value || 0) * 100) / 100).toString();
const reportDate = value => {
  const raw = text(value);
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return iso ? `${iso[3]}/${iso[2]}/${iso[1]}` : raw;
};
const escapeHtml = value => text(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const safeCell = value => /^[\s]*[=+@-]/.test(text(value)) && !/^-?\d+(\.\d+)?$/.test(text(value)) ? `'${text(value)}` : text(value);
const download = (blob, filename) => {
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
};
const columns = [
  { key: 'CUST_DETAILS', label: 'Name' },
  { key: 'PLOT_DETAILS', label: 'Plot No.' },
  { key: 'TTYPE', label: 'TTYPE' },
  { key: 'AREA_SQ_FT', label: 'Area (Sq.Ft.)' },
  { key: 'EMI_AMOUNT', label: 'EMI Amt' },
  { key: 'TOTAL_COST', label: 'Cost' },
  { key: 'PAID_AMOUNT', label: 'Paid Amt' },
  { key: 'BALANCE_AMOUNT', label: 'Balance' },
  { key: 'DOWN_PAYMENT', label: 'DP/Paid' },
  { key: 'EMI_DUE_MONTH', label: 'No.EMI(Due)' },
  { key: 'EMI_AMOUNT_DUE', label: 'BE EMI(Due)' },
  { key: 'EMI_COUNT', label: 'No.EMI(Paid)' },
  { key: 'PAMOUNT', label: 'EMI(Paid)' },
  { key: 'MOBILE_NO', label: 'Contact No.' },
  { key: 'MEMB_NAME', label: 'Agent' },
  { key: 'EMI_DATE', label: 'EMI Date' }
];
const totalsKeys = ['TOTAL_COST', 'PAID_AMOUNT', 'BALANCE_AMOUNT', 'DOWN_PAYMENT', 'EMI_AMOUNT_DUE', 'PAMOUNT'];
const styles = `
.cds-page .card{margin-bottom:12px;border:1px solid var(--bs-border-color,#e9ebec);border-radius:6px}.cds-page .card-header{padding:12px 15px;background:var(--vz-card-bg,var(--bs-body-bg,#fff))}.cds-page .card-body{padding:12px 15px}.cds-page .form-label{font-size:12px;font-weight:500;margin-bottom:4px}.cds-page .form-select,.cds-page .sacchi-searchable-select-trigger{min-height:34px;font-size:13px}.cds-page .cds-report-wrap{max-height:600px;overflow:auto}.cds-page .cds-table{font-size:12px;min-width:1450px}.cds-page .cds-table th,.cds-page .cds-table td{padding:4px 6px;vertical-align:middle;border:1px solid #999;white-space:nowrap}.cds-page .cds-table thead th{position:sticky;top:0;z-index:2;background:#0f9;color:#111;text-align:center}.cds-page .cds-report-title{position:sticky;top:0;z-index:3;background:#fee53f;text-align:center;font-size:16px;font-weight:700}.cds-page .cds-report-project{background:#fee53f;text-align:center;font-size:15px;font-weight:700}.cds-page .cds-table tfoot td{position:sticky;bottom:0;background:#0f9;font-weight:700;text-align:right}.cds-page .cds-name{min-width:290px;white-space:normal!important}.cds-page .cds-name-wrap{display:flex;align-items:flex-start;gap:7px}.cds-page .cds-name-wrap a{flex:1;min-width:0}.cds-page .cds-type{display:inline-block;min-width:40px;padding:1px 5px;border-radius:4px;font-weight:700}.cds-page .cds-type-rl{background:#d9eaff;color:#124c8c}.cds-page .cds-type-norl{background:#ededed;color:#454545}.cds-page .cds-due-count{display:inline-block;min-width:22px;margin-left:4px;padding:1px 6px;border-radius:10px;background:rgba(0,0,0,.12);font-size:11px}.cds-page .cds-filter-group{display:inline-flex;align-items:center;gap:5px}.cds-page .cds-filter-btn{min-width:80px;border:1px solid #2f5597;background:#fff;color:#2f5597;font-weight:600}.cds-page .cds-filter-btn.active,.cds-page .cds-filter-btn:hover{background:#2f5597;color:#fff}.cds-page .cds-whatsapp{width:24px;height:24px;padding:0;border:0;border-radius:50%;background:#25d366;color:#fff;display:inline-flex;align-items:center;justify-content:center}.cds-page .cds-whatsapp:hover{background:#128c7e}.cds-page .cds-modal-backdrop{position:fixed;inset:0;z-index:1060;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;padding:12px}.cds-page .cds-modal{width:min(1100px,100%);max-height:calc(100vh - 24px);overflow:auto;background:var(--bs-body-bg,#fff);border-radius:12px;box-shadow:0 18px 50px rgba(22,34,51,.22)}.cds-page .cds-modal-header{background:#2f5597;color:#fff;padding:16px 20px;display:flex;justify-content:space-between;align-items:flex-start}.cds-page .cds-modal-body,.cds-page .cds-modal-footer{padding:14px 18px}.cds-page .cds-modal-footer{display:flex;justify-content:flex-end;gap:8px;border-top:1px solid var(--bs-border-color,#ddd)}.cds-page .cds-sms-table-wrap{max-height:390px;overflow:auto;border:1px solid #dee2e6;border-radius:8px}.cds-page .cds-sms-table{margin:0}.cds-page .cds-sms-table thead th{position:sticky;top:0;z-index:1;background:#eef3fb}.cds-page .cds-sms-summary{display:flex;gap:20px;justify-content:space-between;flex-wrap:wrap;padding:10px 12px;margin-bottom:12px;border:1px solid #dbe5f3;border-radius:8px;background:#f6f9fe}.cds-page .cds-sms-status{display:inline-block;min-width:65px;padding:3px 8px;border-radius:10px;text-align:center;font-size:11px;font-weight:600}.cds-page .cds-sms-waiting{background:#eef1f5;color:#59636e}.cds-page .cds-sms-sending{background:#fff3cd;color:#856404}.cds-page .cds-sms-sent{background:#d1e7dd;color:#0f5132}.cds-page .cds-sms-failed{background:#f8d7da;color:#842029}.cds-page .cds-sms-current{background:#fff3cd}.cds-page .cds-sms-progress{height:12px}.cds-page .cds-sms-row-sent td{background:#f2fbf6}.cds-page .cds-sms-row-failed td{background:#fff3f4}
@media(max-width:767.98px){.cds-page .card-body{padding:10px}.cds-page .cds-filter-group{width:100%;overflow-x:auto}.cds-page .cds-filter-btn{min-width:85px}.cds-page .cds-name{min-width:230px}.cds-page .cds-sms-summary{gap:8px}.cds-page .cds-modal-footer{position:sticky;bottom:0;background:var(--bs-body-bg,#fff)}}
@media print{.cds-page .cds-screen-only{display:none!important}.cds-page .cds-report-wrap{max-height:none;overflow:visible}.cds-page .cds-table{min-width:0;font-size:8px}.cds-page .cds-table th,.cds-page .cds-table td{white-space:normal;padding:2px}.cds-page .cds-table thead th,.cds-page .cds-table tfoot td{position:static}}
`;

export default function CustomerDueSummaryPage({ companySelection, menuList = [] }) {
  const cpCode = text(companySelection?.selected?.code);
  const permission = getPagePermission(menuList, menuId);
  const pageTitle = permission.name || 'Customer Due Summary';
  const cachedCompany = companyMetadata(companySelection);
  const selectedCompanyFullName = text(companySelection?.selected?.FULL_NAME || companySelection?.selected?.fullName).trim();
  const [projects, setProjects] = useState([]);
  const [executives, setExecutives] = useState([]);
  const [company, setCompany] = useState({ name: '', address: '' });
  const [projectCode, setProjectCode] = useState('0');
  const [memberCode, setMemberCode] = useState('0');
  const [report, setReport] = useState(null);
  const [activeDueFilter, setActiveDueFilter] = useState('all');
  const [activeTypeFilter, setActiveTypeFilter] = useState('all');
  const [loadingPage, setLoadingPage] = useState(false);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useToastState('', 'error');
  const [notice, setNotice] = useToastState('', 'success');
  const [smsOpen, setSmsOpen] = useState(false);
  const [smsRows, setSmsRows] = useState([]);
  const [smsRunning, setSmsRunning] = useState(false);
  const [singleSending, setSingleSending] = useState('');
  const [smsProgress, setSmsProgress] = useState({ current: 0, total: 0, sent: 0, failed: 0, customer: '' });
  const smsRowRefs = useRef(new Map());

  useEffect(() => {
    setProjects([]); setExecutives([]); setCompany({ name: '', address: '' });
    setReport(null); setProjectCode('0'); setMemberCode('0'); setError(''); setNotice('');
    if (!cpCode || !permission.canView) { setLoadingPage(false); return; }
    const controller = new AbortController();
    async function loadFilters() {
      setLoadingPage(true);
      try {
        let raw = await getCustomerDueSummaryPageData(cpCode, controller.signal);
        if (controller.signal.aborted) return;
        // Accept direct, wrapped, and JSON-string responses.
        for (let i = 0; i < 5; i++) {
          if (typeof raw === 'string') { raw = JSON.parse(raw); continue; }
          const obj = normalize(raw);
          if (obj.PROJECTS !== undefined || obj.EXECUTIVES !== undefined) break;
          const next = obj.DATA ?? obj.RESPONSEDATA;
          if (next == null) break;
          raw = next;
        }
        const data = normalize(raw);
        const parseList = value => typeof value === 'string' ? JSON.parse(value) : value;
        const projectList = parseList(data.PROJECTS);
        const executiveList = parseList(data.EXECUTIVES);
        setProjects(Array.isArray(projectList) ? projectList.map(normalize) : []);
        setExecutives(Array.isArray(executiveList) ? executiveList.map(normalize) : []);
        const details = parseList(data.COMPANYDETAILS);
        const metadata = normalize(Array.isArray(details) ? details[0] : details);
        setCompany({ name: text(metadata.FULL_NAME) || selectedCompanyFullName || cachedCompany.name, address: cachedCompany.address || text(metadata.ADDRESS) });
        console.debug('Customer Due Summary filter response', {
          companyCode: cpCode, keys: Object.keys(data),
          projects: Array.isArray(projectList) ? projectList.length : null,
          executives: Array.isArray(executiveList) ? executiveList.length : null
        });
        if (!Array.isArray(projectList) || !Array.isArray(executiveList)) {
          setError('API response missing: ' + [!Array.isArray(projectList) && 'projects', !Array.isArray(executiveList) && 'executives'].filter(Boolean).join(', '));
        } else if (!projectList.length || !executiveList.length) {
          setNotice(`Projects returned: ${projectList.length}; Executives returned: ${executiveList.length}.`);
        }
      } catch (reason) {
        if (!controller.signal.aborted) setError(reason.message || 'Unable to load Customer Due Summary filters.');
      } finally {
        if (!controller.signal.aborted) setLoadingPage(false);
      }
    }
    loadFilters();
    return () => controller.abort();
  }, [cpCode, permission.canView]);

  const projectOptions = useMemo(() => [{ value: '0', label: 'All Projects' }, ...projects.map(row => {
    const value = text(row.PROJECT_CODE ?? row.PROJECTCODE ?? row.VALUE).trim();
    return { value, label: text(row.NAME || row.PROJECT_NAME || row.PROJECTNAME || row.TEXT || value) };
  }).filter(option => option.value !== '' && option.value !== '0')], [projects]);
  const executiveOptions = useMemo(() => toExecutiveOptions(executives, 'All'), [executives]);
  const canSendReminders = cpCode !== '0';
  const reportRows = report?.rows || [];
  const visibleRows = useMemo(() => reportRows.filter(row => {
    const due = amount(row.EMI_AMOUNT_DUE);
    const type = (text(row.TTYPE).trim().toUpperCase() || 'NORL');
    const dueMatch = activeDueFilter === 'all' || (activeDueFilter === 'pending' && due > 0) || (activeDueFilter === 'not-pending' && due <= 0);
    const typeMatch = activeTypeFilter === 'all' || type === activeTypeFilter;
    return dueMatch && typeMatch;
  }), [reportRows, activeDueFilter, activeTypeFilter]);
  const counts = useMemo(() => {
    const result = { all: 0, pending: 0, notPending: 0, typeAll: 0, rl: 0, norl: 0 };
    reportRows.forEach(row => {
      const due = amount(row.EMI_AMOUNT_DUE);
      const type = text(row.TTYPE).trim().toUpperCase() || 'NORL';
      if (activeTypeFilter === 'all' || type === activeTypeFilter) {
        result.all++;
        if (due > 0) result.pending++; else result.notPending++;
      }
      const dueMatch = activeDueFilter === 'all' || (activeDueFilter === 'pending' && due > 0) || (activeDueFilter === 'not-pending' && due <= 0);
      if (dueMatch) {
        result.typeAll++;
        if (type === 'RL') result.rl++;
        if (type === 'NORL') result.norl++;
      }
    });
    return result;
  }, [reportRows, activeDueFilter, activeTypeFilter]);
  const totals = useMemo(() => Object.fromEntries(totalsKeys.map(key => [key, visibleRows.reduce((sum, row) => sum + amount(row[key]), 0)])), [visibleRows]);
  const pendingRows = useMemo(() => visibleRows.filter(row => amount(row.EMI_AMOUNT_DUE) > 0), [visibleRows]);
  const selectedSmsCount = smsRows.filter(row => row.selected && row.status !== 'sent').length;
  const selectedSmsAmount = smsRows.filter(row => row.selected && row.status !== 'sent').reduce((sum, row) => sum + amount(row.EMI_AMOUNT_DUE), 0);

  async function searchReport(event) {
    event.preventDefault();
    if (loading || loadingPage) return;
    setError(''); setNotice(''); setReport(null); setActiveDueFilter('all'); setActiveTypeFilter('all');
    setLoading(true);
    try {
      const data = await getCustomerDueSummary(cpCode, projectCode || '0', memberCode || '0');
      if (!Array.isArray(data?.rows)) throw new Error('Customer Due Summary rows were not returned by the API.');
      setReport({ rows: data.rows.map((row, index) => ({ ...normalize(row), _DISPLAY_SRNO: index + 1 })), projectName: text(data.projectName), companyName: selectedCompanyFullName || text(data.companyName || company.name || cachedCompany.name), companyAddress: cachedCompany.address || text(data.companyAddress || company.address), projectCode });
    } catch (reason) {
      setError(reason.message || 'Unable to load Customer Due Summary.');
    } finally {
      setLoading(false);
    }
  }

  function resetFilters() {
    if (loading || smsRunning) return;
    setProjectCode('0'); setMemberCode('0'); setReport(null); setActiveDueFilter('all'); setActiveTypeFilter('all'); setError(''); setNotice('');
  }

  const headers = ['Sr.', ...columns.map(column => column.label)];
  const recordValues = visibleRows.map(row => [text(row._DISPLAY_SRNO), ...columns.map(column => column.key === 'TTYPE' ? (text(row.TTYPE).trim().toUpperCase() || 'NORL') : column.key === 'EMI_DATE' ? reportDate(row[column.key]) : text(row[column.key]))]);
  const totalValues = ['Total', '', '', '', '', '', reportNumber(totals.TOTAL_COST), reportNumber(totals.PAID_AMOUNT), reportNumber(totals.BALANCE_AMOUNT), reportNumber(totals.DOWN_PAYMENT), '', reportNumber(totals.EMI_AMOUNT_DUE), '', reportNumber(totals.PAMOUNT), '', '', ''];
  const exportDisabled = loading || exporting || !report;

  async function copyReport() {
    setError('');
    const content = [headers, ...recordValues, totalValues].map(row => row.map(value => safeCell(value).replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\r\n');
    try {
      try {
        if (!navigator.clipboard?.writeText) throw new Error('Clipboard access unavailable.');
        await navigator.clipboard.writeText(content);
      } catch {
        const input = document.createElement('textarea');
        input.value = content; input.style.cssText = 'position:fixed;left:-9999px;top:0'; input.readOnly = true; document.body.appendChild(input);
        try { input.select(); if (!document.execCommand('copy')) throw new Error('Clipboard access denied.'); } finally { input.remove(); }
      }
      setNotice(`${visibleRows.length} records copied.`);
    } catch (reason) { setError(reason.message || 'Unable to copy the report.'); }
  }

  async function exportExcel() {
    if (!report) return;
    setError(''); setExporting(true);
    try {
      const { default: ExcelJS } = await import('exceljs');
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('Customer Due Summary', { views: [{ state: 'frozen', ySplit: 4 }] });
      sheet.addRow([selectedCompanyFullName || report.companyName || cachedCompany.name || '']);
      sheet.addRow([cachedCompany.address || report.companyAddress || '']);
      sheet.addRow(['Customer Due Summary']);
      sheet.addRow([report.projectName]);
      sheet.addRow(headers);
      recordValues.forEach(row => sheet.addRow(row));
      sheet.addRow(totalValues);
      const lastColumn = headers.length;
      [1, 2, 3, 4].forEach(index => sheet.mergeCells(index, 1, index, lastColumn));
      sheet.getRow(1).font = { bold: true, size: 14 };
      sheet.getRow(1).alignment = { horizontal: 'center' };
      sheet.getRow(2).alignment = { horizontal: 'center' };
      sheet.getRow(3).font = { bold: true, size: 14 };
      sheet.getRow(3).alignment = { horizontal: 'center' };
      sheet.getRow(4).font = { bold: true, size: 12 };
      sheet.getRow(4).alignment = { horizontal: 'center' };
      sheet.getRow(5).font = { bold: true, color: { argb: 'FF111111' } };
      sheet.getRow(5).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF00FF99' } };
      sheet.getRow(sheet.rowCount).font = { bold: true };
      sheet.getRow(sheet.rowCount).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF00FF99' } };
      sheet.columns.forEach((column, index) => { column.width = index === 1 ? 36 : 18; column.alignment = { vertical: 'middle', wrapText: true }; });
      sheet.autoFilter = { from: { row: 5, column: 1 }, to: { row: 5, column: lastColumn } };
      const buffer = await workbook.xlsx.writeBuffer();
      download(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'customer-due-summary.xlsx');
    } catch (reason) { setError(reason.message || 'Unable to export Excel.'); }
    finally { setExporting(false); }
  }

  function printReport() {
    if (!report) return;
    setError('');
    const printWindow = window.open('', '_blank');
    if (!printWindow) { setError('Allow pop-ups to print the report.'); return; }
    const heading = headers.map(label => `<th>${escapeHtml(label)}</th>`).join('');
    const body = recordValues.map(row => `<tr>${row.map(value => `<td>${escapeHtml(value)}</td>`).join('')}</tr>`).join('');
    const footer = totalValues.map((value, index) => `<td${index === 0 ? '' : ' style="text-align:right"'}>${escapeHtml(value)}</td>`).join('');
    printWindow.document.open();
    const companyName = selectedCompanyFullName || report.companyName || cachedCompany.name, companyAddress = cachedCompany.address || report.companyAddress;
    printWindow.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Customer Due Summary</title><style>@page{size:A3 landscape;margin:8mm}*{box-sizing:border-box}body{margin:0;color:#222;font:9px Arial,sans-serif}h2,h3,p{text-align:center;margin:3px 0}h2{font-size:16px}h3{font-size:14px}table{width:100%;border-collapse:collapse;table-layout:auto}th,td{border:1px solid #777;padding:3px;text-align:center;vertical-align:middle}th{background:#0f9}tfoot td{background:#0f9;font-weight:bold}thead{display:table-header-group}tr{break-inside:avoid;page-break-inside:avoid}.name{text-align:left;min-width:220px;white-space:normal;overflow-wrap:anywhere}</style></head><body>${companyName ? `<h2>${escapeHtml(companyName)}</h2>` : ''}${companyAddress ? `<p>${escapeHtml(companyAddress)}</p>` : ''}<h2>Customer Due Summary</h2><h3>${escapeHtml(report.projectName)}</h3><table><thead><tr>${heading}</tr></thead><tbody>${body}</tbody><tfoot><tr>${footer}</tr></tfoot></table></body></html>`);
    printWindow.document.close(); printWindow.focus(); printWindow.print();
  }

  function openBulkSms() {
    if (!canSendReminders) { setError('Reminders are unavailable for All Companies.'); return; }
    setSmsRows(pendingRows.map(row => ({ ...row, selected: true, status: 'waiting', error: '' })));
    setSmsProgress({ current: 0, total: pendingRows.length, sent: 0, failed: 0, customer: '' });
    setSmsOpen(true);
  }

  async function sendSingleReminder(row) {
    if (!canSendReminders) { setError('Reminders are unavailable for All Companies.'); return; }
    const srno = text(row.SRNO).trim();
    if (!srno) { setError('Sale record number was not found.'); return; }
    const customer = text(row.CUST_DETAILS) || 'customer';
    const mobile = text(row.MOBILE_NO);
    if (!await confirmAction(`Send EMI due reminder to ${customer} on mobile number ${mobile}?`, { confirmButtonText: 'Yes, Send' })) return;
    setError(''); setSingleSending(srno);
    const closeLoading = showLoadingAlert('Sending reminder...', 'Please wait while the EMI reminder is being sent.');
    try {
      const result = await sendCustomerDueReminder(cpCode, srno, report?.projectCode || '0');
      const succeeded = result?.ResponseCode === 101 || String(result?.ResponseStatus || '').toLowerCase() === 'success';
      const message = result?.ResponseMessage || result?.message || (succeeded ? 'WhatsApp reminder sent successfully.' : 'Unable to send WhatsApp reminder.');
      if (!succeeded) throw new Error(message);
      showToast('success', message);
    } catch (reason) { showToast('error', reason.message || 'Unable to send WhatsApp reminder.'); }
    finally { closeLoading(); setSingleSending(''); }
  }

  async function sendSelectedSms() {
    if (!canSendReminders) { setError('Reminders are unavailable for All Companies.'); return; }
    const selected = smsRows.filter(row => row.selected && row.status !== 'sent');
    if (!selected.length) { setError('Please select at least one pending customer.'); return; }
    if (!await confirmAction(`Send EMI reminder to ${selected.length} selected customer(s)?`, { confirmButtonText: 'Yes, Send' })) return;
    setError(''); setSmsRunning(true);
    let sent = 0, failed = 0;
    setSmsProgress({ current: 0, total: selected.length, sent, failed, customer: '' });
    for (let index = 0; index < selected.length; index++) {
      const item = selected[index];
      const customer = text(item.CUST_DETAILS) || 'Customer';
      setSmsProgress({ current: index + 1, total: selected.length, sent, failed, customer });
      setSmsRows(current => current.map(row => text(row.SRNO) === text(item.SRNO) ? { ...row, status: 'sending', error: '' } : row));
      await new Promise(resolve => requestAnimationFrame(() => {
        const activeRow = smsRowRefs.current.get(text(item.SRNO));
        activeRow?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
        activeRow?.focus();
        resolve();
      }));
      try {
        const result = await sendCustomerDueReminder(cpCode, text(item.SRNO), report?.projectCode || '0');
        if (!(result?.ResponseCode === 101 || String(result?.ResponseStatus || '').toLowerCase() === 'success')) throw new Error(result?.ResponseMessage || 'Unable to send reminder.');
        sent++;
        setSmsRows(current => current.map(row => text(row.SRNO) === text(item.SRNO) ? { ...row, status: 'sent', selected: false, error: '' } : row));
      } catch (reason) {
        failed++;
        setSmsRows(current => current.map(row => text(row.SRNO) === text(item.SRNO) ? { ...row, status: 'failed', error: reason.message || 'Unable to send reminder.' } : row));
      }
      setSmsProgress({ current: index + 1, total: selected.length, sent, failed, customer });
    }
    setSmsRunning(false);
    setSmsProgress(current => ({ ...current, customer: '' }));
  }

  if (!cpCode || !permission.canView) return <div className="page-content"><div className="container-fluid"><div className="alert alert-warning">{!cpCode ? 'Select a company to view Customer Due Summary.' : 'You do not have permission to view Customer Due Summary.'}</div></div></div>;

  return <div className="page-content cds-page"><style>{styles}</style><div className="container-fluid">
    <PageHeading title={pageTitle} subtitle="Review customer EMI dues and pending balances."/>
    <section className="card"><div className="card-body"><form className="row align-items-end g-2" onSubmit={searchReport}>
      <div className="col-12 col-md-5 col-lg-4"><SearchableSelect id="customer-due-project" label="Project" options={projectOptions} value={projectCode} onChange={setProjectCode} disabled={loadingPage || loading} placeholder="All Projects"/></div>
      <div className="col-12 col-md-5 col-lg-4"><SearchableSelect id="customer-due-executive" label="Executive" options={executiveOptions} value={memberCode} onChange={setMemberCode} disabled={loadingPage || loading} placeholder="All"/></div>
      <div className="col-6 col-md-2 d-grid"><button type="submit" className="btn btn-primary btn-sm" disabled={loading || loadingPage}><i className={loading ? 'ri-loader-4-line me-1' : 'ri-search-line me-1'} aria-hidden="true"/>{loading ? 'Loading...' : 'Search'}</button></div>
      <div className="col-6 col-md-2 d-grid"><button type="button" className="btn btn-soft-secondary btn-sm" onClick={resetFilters} disabled={loading || smsRunning}><i className="ri-refresh-line me-1" aria-hidden="true"/>Reset</button></div>
      {loadingPage && <div className="col-12 small text-muted" role="status"><span className="spinner-border spinner-border-sm me-1"/>Loading projects and executives...</div>}
    </form></div></section>
    {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}
    {loading && <section className="card"><div className="card-body text-center py-5"><span className="spinner-border text-primary" role="status"/><div className="mt-2 text-muted">Loading Customer Due Summary...</div></div></section>}
    {report && !loading && <section className="card"><div className="card-body">
      <div className="d-flex flex-wrap align-items-center gap-2 mb-3 cds-screen-only"><div className="btn-group" role="group" aria-label="Report actions"><button type="button" className="btn btn-primary btn-sm" onClick={exportExcel} disabled={exportDisabled}><i className="ri-file-excel-2-line me-1" aria-hidden="true"/>{exporting ? 'Exporting...' : 'Excel'}</button><button type="button" className="btn btn-primary btn-sm" onClick={printReport} disabled={exportDisabled}><i className="ri-printer-line me-1" aria-hidden="true"/>Print</button></div>
        <div className="cds-filter-group ms-lg-auto" role="group" aria-label="Due status filter">{[['all','All',counts.all],['pending','Pending',counts.pending],['not-pending','Not Pending',counts.notPending]].map(([key,label,count]) => <button key={key} type="button" className={`btn btn-sm cds-filter-btn${activeDueFilter === key ? ' active' : ''}`} onClick={() => setActiveDueFilter(key)}>{label}<span className="cds-due-count">{count}</span></button>)}</div>
        <div className="cds-filter-group" role="group" aria-label="Plot type filter"><span className="fw-semibold text-nowrap">Type:</span>{[['all','All',counts.typeAll],['RL','RL',counts.rl],['NORL','NORL',counts.norl]].map(([key,label,count]) => <button key={key} type="button" className={`btn btn-sm cds-filter-btn${activeTypeFilter === key ? ' active' : ''}`} onClick={() => setActiveTypeFilter(key)}>{label}<span className="cds-due-count">{count}</span></button>)}</div>
        {canSendReminders && <button type="button" className="btn btn-danger btn-sm" onClick={openBulkSms} disabled={!pendingRows.length || smsRunning}><i className="ri-message-2-line me-1" aria-hidden="true"/>Send SMS</button>}
      </div>
      <div className="cds-report-wrap table-responsive"><table className="table table-sm table-hover mb-0 cds-table"><thead><tr><th colSpan={17} className="cds-report-title" style={{ position: 'static' }}>Customer Due Summary</th></tr><tr><th colSpan={17} className="cds-report-project" style={{ position: 'static' }}>{text(report.projectName)}</th></tr><tr><th>Sr.</th>{columns.map(column => <th key={column.key} title={column.key === 'EMI_AMOUNT_DUE' ? 'EMI Balance Amount' : column.key === 'PAMOUNT' ? 'EMI Paid Amount' : undefined}>{column.label}</th>)}</tr></thead><tbody>
        {visibleRows.map((row, index) => { const type = text(row.TTYPE).trim().toUpperCase() || 'NORL'; return <tr key={`${text(row.SRNO)}-${index}`}><td>{text(row._DISPLAY_SRNO)}</td><td className="cds-name"><div className="cds-name-wrap"><a href={`/customerstatement/${encodeURIComponent(text(row.SRNO))}`} target="_blank" rel="noreferrer" onClick={event => { if (!text(row.SRNO)) { event.preventDefault(); setError('Sale record number was not found.'); } }} title="Open customer statement">{text(row.CUST_DETAILS)}</a>{canSendReminders && amount(row.EMI_AMOUNT_DUE) > 0 && <button type="button" className="cds-whatsapp" title="Send EMI reminder on WhatsApp" aria-label={`Send EMI reminder to ${text(row.CUST_DETAILS)}`} disabled={smsRunning || Boolean(singleSending)} onClick={() => sendSingleReminder(row)}>{singleSending === text(row.SRNO) ? <span className="spinner-border spinner-border-sm"/> : <i className="ri-whatsapp-fill" aria-hidden="true"/>}</button>}</div></td><td>{text(row.PLOT_DETAILS)}</td><td><span className={`cds-type ${type === 'RL' ? 'cds-type-rl' : 'cds-type-norl'}`}>{type}</span></td><td>{text(row.AREA_SQ_FT)}</td><td>{text(row.EMI_AMOUNT)}</td><td className="text-end">{text(row.TOTAL_COST)}</td><td className="text-end">{text(row.PAID_AMOUNT)}</td><td className="text-end">{text(row.BALANCE_AMOUNT)}</td><td>{text(row.DOWN_PAYMENT)}</td><td className="text-center fw-bold" style={{ background: '#ff9933', color: '#4a1616' }}>{text(row.EMI_DUE_MONTH)}</td><td className="text-end">{text(row.EMI_AMOUNT_DUE)}</td><td className="text-center fw-bold" style={{ background: '#ff9933', color: '#99ff33' }}>{text(row.EMI_COUNT)}</td><td className="text-end">{text(row.PAMOUNT)}</td><td>{text(row.MOBILE_NO)}</td><td>{text(row.MEMB_NAME)}</td><td>{reportDate(row.EMI_DATE)}</td></tr>; })}
        {!visibleRows.length && <tr><td colSpan={17} className="text-center text-muted py-4">{reportRows.length ? 'No records match the selected filters.' : 'No customer due records found.'}</td></tr>}
        </tbody><tfoot><tr><td/><td/><td/><td/><td/><td/><td className="sum-total-cost">{reportNumber(totals.TOTAL_COST)}</td><td className="sum-paid-amount">{reportNumber(totals.PAID_AMOUNT)}</td><td className="sum-balance-amount">{reportNumber(totals.BALANCE_AMOUNT)}</td><td className="sum-down-payment">{reportNumber(totals.DOWN_PAYMENT)}</td><td/><td className="sum-due-amount">{reportNumber(totals.EMI_AMOUNT_DUE)}</td><td/><td className="sum-paid-emi-amount">{reportNumber(totals.PAMOUNT)}</td><td/><td/><td/></tr></tfoot></table></div>
      {(selectedCompanyFullName || report.companyName || cachedCompany.name || cachedCompany.address || report.companyAddress) ? <div className="small text-muted mt-2"><span>{[selectedCompanyFullName || report.companyName || cachedCompany.name, cachedCompany.address || report.companyAddress].filter(Boolean).join(' · ')}</span></div> : null}
    </div></section>}
    {smsOpen && <div className="cds-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !smsRunning) setSmsOpen(false); }}><section className="cds-modal" role="dialog" aria-modal="true" aria-labelledby="cds-sms-title"><header className="cds-modal-header"><div><h5 id="cds-sms-title" className="mb-1"><i className="ri-message-2-line me-1" aria-hidden="true"/>Send Pending EMI Reminder</h5><small>Select all customers or choose customers manually.</small></div><button type="button" className="btn-close btn-close-white" aria-label="Close" disabled={smsRunning} onClick={() => setSmsOpen(false)}/></header><div className="cds-modal-body"><div className="cds-sms-summary"><div><strong>Pending customers:</strong> {smsRows.length}</div><div><strong>Selected:</strong> {selectedSmsCount}</div><div><strong>Total pending amount:</strong> ₹ {reportNumber(selectedSmsAmount)}</div></div><div className="cds-sms-table-wrap"><table className="table table-bordered table-hover align-middle cds-sms-table"><thead><tr><th className="text-center"><input type="checkbox" aria-label="Select all pending customers" checked={smsRows.length > 0 && smsRows.filter(row => row.status !== 'sent').every(row => row.selected)} disabled={smsRunning || !smsRows.some(row => row.status !== 'sent')} onChange={event => setSmsRows(current => current.map(row => row.status === 'sent' ? row : { ...row, selected: event.target.checked }))}/></th><th>Sr.</th><th>Name</th><th>Contact</th><th>Pending EMI</th><th>Pending Amount</th><th>Status</th></tr></thead><tbody>{smsRows.map((row, index) => <tr key={`${text(row.SRNO)}-${index}`} ref={element => { if (element) smsRowRefs.current.set(text(row.SRNO), element); else smsRowRefs.current.delete(text(row.SRNO)); }} tabIndex="-1" className={row.status === 'sent' ? 'cds-sms-row-sent' : row.status === 'failed' ? 'cds-sms-row-failed' : row.status === 'sending' ? 'cds-sms-current' : ''}><td className="text-center"><input type="checkbox" aria-label={`Select ${text(row.CUST_DETAILS)}`} checked={row.selected} disabled={smsRunning || row.status === 'sent'} onChange={event => setSmsRows(current => current.map(item => text(item.SRNO) === text(row.SRNO) ? { ...item, selected: event.target.checked } : item))}/></td><td>{index + 1}</td><td>{text(row.CUST_DETAILS)}</td><td>{text(row.MOBILE_NO)}</td><td>{text(row.EMI_DUE_MONTH) || '0'}</td><td className="text-end">{text(row.EMI_AMOUNT_DUE) || '0'}</td><td title={row.error}><span className={`cds-sms-status cds-sms-${row.status}`}>{row.status[0].toUpperCase() + row.status.slice(1)}</span></td></tr>)}{!smsRows.length && <tr><td colSpan={7} className="text-center py-4">No pending EMI customer found.</td></tr>}</tbody></table></div>
        {smsRunning && <div className="mt-3" aria-live="polite"><div className="d-flex justify-content-between mb-1"><span>{smsProgress.current ? `Sending SMS ${smsProgress.current} of ${smsProgress.total} - ${smsProgress.customer}` : `Preparing SMS reminders (${smsProgress.total})`}</span><span>{smsProgress.total ? Math.round(smsProgress.current / smsProgress.total * 100) : 0}%</span></div><div className="progress cds-sms-progress"><div className="progress-bar progress-bar-striped progress-bar-animated" style={{ width: `${smsProgress.total ? Math.round(smsProgress.current / smsProgress.total * 100) : 0}%` }}/></div><div className="small mt-2">Sent: {smsProgress.sent} | Failed: {smsProgress.failed} | Processed: {smsProgress.current}/{smsProgress.total}</div></div>}
        {!smsRunning && smsProgress.total > 0 && smsProgress.current === smsProgress.total && <div className="alert alert-info py-2 mt-3 mb-0">All {smsProgress.total} reminders processed. Sent: {smsProgress.sent} · Failed: {smsProgress.failed}</div>}
      </div><footer className="cds-modal-footer"><button type="button" className="btn btn-light" disabled={smsRunning} onClick={() => setSmsOpen(false)}>Close</button><button type="button" className="btn btn-success" disabled={smsRunning || selectedSmsCount === 0} onClick={sendSelectedSms}>{smsRunning ? <><span className="spinner-border spinner-border-sm me-2"/>Sending...</> : <><i className="ri-send-plane-fill me-1" aria-hidden="true"/>Send Selected</>}</button></footer></section></div>}
  </div></div>;
}
