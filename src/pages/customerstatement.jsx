import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useToastState } from '../utils/toastState.js';
import { useLocation } from 'react-router-dom';
import SearchableSelect from '../components/SearchableSelect.jsx';
import PaymentReceiptModal from '../components/PaymentReceiptModal.jsx';
import { getPagePermission } from '../services/pagePermission.js';
import { getCustomerStatementPageData, getCustomerStatement, getCustomerStatementInitialSelection, saveFollowUp } from '../services/sacchidanandApi.js';
import { confirmAction, showLoadingAlert } from '../utils/confirmation.js';
import PageHeading from '../components/PageHeading.jsx';

export const menuId = 54;
const statementCss = ` .cs-legacy{font:12px Arial,sans-serif;color:#222;background:#fff}.cs-legacy table{width:100%;border-collapse:collapse;table-layout:fixed;margin:0 0 8px}.cs-legacy td,.cs-legacy th{border:1px solid #999;padding:3px 6px;vertical-align:top;overflow-wrap:anywhere;text-align:left;background:#fff}.cs-legacy .cs-info td{border-left:0;border-right:0}.cs-legacy .cs-info{border:2px solid #999}.cs-legacy .cs-info strong{font-weight:700}.cs-legacy .cs-name{text-align:center;font-size:18px;font-weight:bold}.cs-legacy .cs-address{text-align:center;font-weight:bold}.cs-legacy .cs-space{height:18px}.cs-legacy .cs-exec{color:#405189}.cs-legacy .cs-remark,.cs-legacy tfoot td{color:#c00}.cs-legacy thead th{background:#a4bac5;color:#fff;font-weight:bold}.cs-legacy .cs-num{text-align:right}.cs-legacy .cs-receipt{color:#405189}.cs-legacy button{font:inherit;white-space:normal;text-align:left}.cs-legacy .cs-info td:nth-child(even){font-weight:bold}`;
const fmt = value => value == null ? '' : String(value);
const norm = row => Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key.toUpperCase(), value]));
const iso = value => {
  const text = fmt(value);
  const ymd = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  const dmy = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  return ymd ? `${ymd[1]}-${ymd[2]}-${ymd[3]}` : dmy ? `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}` : '';
};
const date = value => { const result = iso(value); return result ? `${result.slice(8)}/${result.slice(5, 7)}/${result.slice(0, 4)}` : fmt(value); };
const validIsoDate = value => {
  const result = iso(value);
  if (!result) return '';
  const [year, month, day] = result.split('-').map(Number);
  const parsed = new Date(year, month - 1, day);
  return parsed.getFullYear() === year && parsed.getMonth() === month - 1 && parsed.getDate() === day ? result : '';
};
const money = value => Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const esc = value => fmt(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const initialDate = () => { const now = new Date(); return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

function routeCustomerId(location) {
  const query = new URLSearchParams(location.search);
  const queryId = query.get('SRNO') || query.get('srno') || query.get('id') || query.get('Id');
  if (queryId && /^\d+$/.test(queryId) && Number(queryId) > 0) return queryId;
  const match = location.pathname.match(/\/(\d+)\/?$/);
  return match ? match[1] : '';
}

export default function CustomerstatementPage({ companySelection, menuList = [] }) {
  const location = useLocation();
  const cp = fmt(companySelection?.selected?.code);
  const selectedCompanyName = fmt(companySelection?.selected?.name || companySelection?.selected?.label || companySelection?.selected?.FULL_NAME || companySelection?.selected?.fullName);
  const selectedCompanyAddress = fmt(companySelection?.selected?.Address || companySelection?.selected?.address);
  const pagePermission = getPagePermission(menuList, menuId);
  const permission = cp === '0' ? { ...pagePermission, canEdit: false, canDelete: false } : pagePermission;
  const pageTitle = pagePermission.name || 'Customer Statement';
  const canAddFollowUp = getPagePermission(menuList, 55).canEdit;
  const requestedSrno = useMemo(() => routeCustomerId(location), [location.pathname, location.search]);
  const [masters, setMasters] = useState({ statuses: [], projects: [], customers: [], company: {} });
  const [mastersReady, setMastersReady] = useState(false);
  const [type, setType] = useState('0');
  const [project, setProject] = useState('0');
  const [rows, setRows] = useState([]);
  const [selected, setSelected] = useState(null);
  const [statement, setStatement] = useState({ details: [], transactions: [], followUps: [] });
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState({ key: '', direction: 'asc' });
  const [exporting, setExporting] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(false);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useToastState('', 'error');
  const [notice, setNotice] = useToastState('', 'success');
  const [remark, setRemark] = useState('');
  const [followDate, setFollowDate] = useState(initialDate);
  const [followDateText, setFollowDateText] = useState(() => date(initialDate()));
  const [receiptSrno, setReceiptSrno] = useState('');
  const pendingAutoSrno = useRef('');
  const detailRequest = useRef(null);

  const loadCustomerDetails = useCallback(async (row, { preserveNotice = false, preserveData = false } = {}) => {
    const customer = norm(row);
    if (!customer.SRNO) return;
    detailRequest.current?.abort();
    const controller = new AbortController();
    detailRequest.current = controller;
    setSelected(customer);
    if (!preserveData) setStatement({ details: [], transactions: [], followUps: [] });
    if (!preserveNotice) setRemark('');
    if (!preserveNotice) setNotice('');
    setError('');
    if (!preserveData) setDetailsLoading(true);
    try {
      const result = await getCustomerStatement(cp, type, project, fmt(customer.SRNO), controller.signal);
      if (!controller.signal.aborted) setStatement({ details: result.details || [], transactions: result.transactions || [], followUps: result.followUps || [] });
    } catch (requestError) {
      if (requestError.name !== 'AbortError') setError(requestError.message);
    } finally {
      if (!controller.signal.aborted && !preserveData) setDetailsLoading(false);
    }
  }, [cp, type, project]);

  useEffect(() => {
    if (!cp || !permission.canView) { setMastersReady(false); return undefined; }
    const controller = new AbortController();
    setMastersReady(false);
    setRows([]);
    setSelected(null);
    setStatement({ details: [], transactions: [], followUps: [] });
    pendingAutoSrno.current = '';
    setError('');
    (async () => {
      try {
        const result = await getCustomerStatementPageData(cp, controller.signal);
        if (controller.signal.aborted) return;
        const loaded = {
          statuses: (result.statuses || []).map(norm),
          projects: (result.projects || []).map(norm),
          customers: (result.customers || []).map(norm),
          company: result.company || {}
        };
        setMasters(loaded);
        if (requestedSrno) {
          const initial = await getCustomerStatementInitialSelection(cp, requestedSrno, controller.signal);
          if (controller.signal.aborted) return;
          const projectCode = fmt(initial.projectCode);
          if (!loaded.projects.some(item => fmt(item.PROJECT_CODE || item.SRNO) === projectCode)) throw new Error('The requested customer plot is not available in the selected company.');
          pendingAutoSrno.current = requestedSrno;
          setProject(projectCode);
          const requestedType = new URLSearchParams(location.search).get('type');
          if (requestedType && loaded.statuses.some(item => fmt(item.SRNO) === requestedType)) setType(requestedType);
        }
        setMastersReady(true);
      } catch (requestError) {
        if (requestError.name !== 'AbortError') setError(requestError.message);
      }
    })();
    return () => controller.abort();
  }, [cp, permission.canView, requestedSrno, location.search, refresh]);

  useEffect(() => {
    if (!cp || !permission.canView || !mastersReady) return undefined;
    const controller = new AbortController();
    setLoading(true);
    setError('');
    setRows([]);
    setSelected(null);
    setStatement({ details: [], transactions: [], followUps: [] });
    detailRequest.current?.abort();
    (async () => {
      try {
        const result = await getCustomerStatement(cp, type, project, '0', controller.signal);
        if (controller.signal.aborted) return;
        const list = (result.rows || []).map(norm);
        setRows(list);
        const autoId = pendingAutoSrno.current;
        if (autoId) {
          const target = list.find(item => fmt(item.SRNO) === autoId);
          pendingAutoSrno.current = '';
          if (target) await loadCustomerDetails(target);
          else setError('The requested customer was not found in the selected project and type.');
        }
      } catch (requestError) {
        if (requestError.name !== 'AbortError') setError(requestError.message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();
    return () => controller.abort();
  }, [cp, permission.canView, mastersReady, type, project, loadCustomerDetails]);

  useEffect(() => () => detailRequest.current?.abort(), []);

  const statusOptions = [{ value: '0', label: 'All' }, ...masters.statuses.map(item => ({ value: fmt(item.SRNO), label: fmt(item.NAME) }))];
  const projectOptions = [{ value: '0', label: 'All Projects' }, ...masters.projects.map(item => ({ value: fmt(item.PROJECT_CODE || item.SRNO), label: fmt(item.NAME || item.PROJECT_NAME) }))];
  const filtered = useMemo(() => {
    const list = rows.filter(row => !search || `${row.CUST_DETAILS || ''} ${row.PLOT_NO || ''} ${row.SSTATUS || ''}`.toLowerCase().includes(search.toLowerCase()));
    if (!sort.key) return list;
    const numeric = ['TOTAL_COST', 'TOTAL_PAID', 'BALANCE', 'EMI_DUE_MONTH'].includes(sort.key);
    return list.sort((a, b) => {
      const result = numeric
        ? (Number(a[sort.key]) || 0) - (Number(b[sort.key]) || 0)
        : fmt(a[sort.key]).localeCompare(fmt(b[sort.key]), undefined, { numeric: true, sensitivity: 'base' });
      return sort.direction === 'asc' ? result : -result;
    });
  }, [rows, search, sort]);
  function sortColumn(key) {
    setSort(previous => ({ key, direction: previous.key === key && previous.direction === 'asc' ? 'desc' : 'asc' }));
  }
  function sortableHeader(label, key) {
    const active = sort.key === key;
    return <th aria-sort={active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}><button type="button" className="cs-sort" onClick={() => sortColumn(key)} title={`Sort ${label}`} >{label}<i aria-hidden="true" className={active ? (sort.direction === 'asc' ? 'ri-arrow-up-s-line' : 'ri-arrow-down-s-line') : 'ri-arrow-up-down-line text-muted'} /></button></th>;
  }
  const customerOptions = [{ value: '', label: 'Select customer...' }, ...rows.map(row => ({ value: fmt(row.SRNO), label: `${fmt(row.CUST_DETAILS)} — ${fmt(row.PLOT_NO)}` }))];
  const selectedDetails = norm((statement.details || [])[0] || {});
  const statementCompanyName = fmt(selectedDetails.FULL_NAME || selectedDetails.COMPANY_NAME || selectedDetails.COMPANY_DTL || masters.company.FULL_NAME || masters.company.companyName || masters.company.name || selectedCompanyName || 'Customer Statement').trim();
  const followUps = (statement.followUps || []).map(norm);
  const transactions = (statement.transactions || []).map(norm);
  const listTotals = filtered.reduce((total, row) => ({ cost: total.cost + Number(row.TOTAL_COST || 0), paid: total.paid + Number(row.TOTAL_PAID || 0), balance: total.balance + Number(row.BALANCE || 0) }), { cost: 0, paid: 0, balance: 0 });
  const transactionTotals = transactions.reduce((total, row) => ({ debit: total.debit + Number(row.DR || 0), credit: total.credit + Number(row.CR || 0) }), { debit: 0, credit: 0 });
  const selectedSrno = fmt(selected?.SRNO);

  async function submitFollowUp() {
    if (!canAddFollowUp) return setError('You do not have permission to add a follow-up.');
    if (!selectedSrno) return setError('Select a customer first.');
    if (!remark.trim()) return setError('Please enter remark.');
    if (!followDate) return setError('Please select a valid follow-up date.');
    if (!await confirmAction('Are you sure you want to update this follow-up remark?')) return;
    setSaving(true);
    setError('');
    setNotice('');
    const closeLoading = showLoadingAlert('Updating follow-up...');
    try {
      const result = await saveFollowUp(selectedSrno, remark.trim(), followDate);
      setRemark('');
      await loadCustomerDetails(selected, { preserveNotice: true, preserveData: true });
      setNotice(result.message || 'Remark updated successfully.');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      closeLoading();
      setSaving(false);
    }
  }

  function openReceipt(transaction) {
    setError('');
    setReceiptSrno(fmt(transaction.SRNO));
  }

  const exportHeaders = ['Customer Name', 'Plot No.', 'Total', 'Paid', 'Balance', 'EMI Due', 'Status'];
  const exportRows = () => filtered.map(row => [fmt(row.CUST_DETAILS), fmt(row.PLOT_NO), Number(row.TOTAL_COST || 0), Number(row.TOTAL_PAID || 0), Number(row.BALANCE || 0), fmt(row.EMI_DUE_MONTH), fmt(row.SSTATUS)]);
  const exportDisabled = loading || exporting || !filtered.length;
  const safeCell = value => typeof value === 'string' && /^[\s]*[=+@-]/.test(value) ? "'" + value : value;
  function downloadList(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url; link.download = filename;
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function copyCustomers() {
    try {
      await navigator.clipboard.writeText([exportHeaders, ...exportRows()].map(row => row.map(value => fmt(safeCell(value)).replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\n'));
      setError(''); setNotice('Customer list copied.');
    } catch { setError('Unable to copy customer list. Check clipboard permissions.'); }
  }
  async function exportCustomersExcel() {
    setExporting(true);
    try {
      const { default: ExcelJS } = await import('exceljs');
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('Customers', { views: [{ state: 'frozen', ySplit: 1 }] });
      sheet.addRow(exportHeaders); exportRows().forEach(row => sheet.addRow(row));
      sheet.getRow(1).font = { bold: true };
      [42,16,16,16,16,12,25].forEach((width,i) => { sheet.getColumn(i+1).width = width; });
      [3,4,5].forEach(i => { sheet.getColumn(i).numFmt = '#,##0.00'; });
      downloadList(new Blob([await workbook.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'customers.xlsx');
    } catch (err) { setError(err.message || 'Excel export failed.'); } finally { setExporting(false); }
  }
  function exportCustomersCsv() {
    const csv = [exportHeaders, ...exportRows()].map(row => row.map(value => '"' + fmt(safeCell(value)).replace(/"/g, '""') + '"').join(',')).join('\r\n');
    downloadList(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }), 'customers.csv');
  }
  function printCustomers() {
    const win = window.open('', '_blank');
    if (!win) return setError('Allow pop-ups to print the customer list.');
    const name = fmt(selectedCompanyName || masters.company.name);
    win.document.write(`<!doctype html><html><head><title>Customers</title><style>@page{size:A4 landscape;margin:10mm}body{font:11px Arial}h2,p{text-align:center}table{width:100%;border-collapse:collapse}th,td{border:1px solid #aaa;padding:4px;text-align:left}thead{display:table-header-group}tr{break-inside:avoid}</style></head><body><h2>${esc(name)}</h2><p>Customers (${filtered.length})</p><table><thead><tr>${exportHeaders.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${exportRows().map(row => `<tr>${row.map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></body></html>`);
    win.document.close(); win.focus(); setTimeout(() => win.print(), 250);
  }
  function statusBadge(value) {
    const full = fmt(value);
    const key = full.toLowerCase().replace(/\s+/g, '');
    const [label, color] = ({agreement:['Agreement','success'], 'cancelled(customer)':['Cancel (Cust)','danger'], 'cancelled(own)':['Cancel (Own)','danger'], token:['Token','warning'], register:['Register','info']})[key] || [full,'secondary'];
    return <span className={`badge cs-status bg-${color}-subtle text-${color}`} title={full} aria-label={full}>{label}</span>;
  }

  function printStatement() {
    if (detailsLoading || !selected || !statement.details.length) return;
    const source = document.getElementById('cs-statement-document');
    if (!source) return;
    const copy = source.cloneNode(true);
    copy.querySelectorAll('button').forEach(button => {
      const span = document.createElement('span');
      span.className = 'cs-receipt';
      span.textContent = button.textContent;
      button.replaceWith(span);
    });
    const watermark = statementCompanyName ? `<div class="cs-print-watermark" aria-hidden="true">${Array.from({ length: 3 }, () => `<span>${esc(statementCompanyName)}</span>`).join('')}</div>` : '';
    const printWindow = window.open('', '_blank');
    if (!printWindow) { setError('Allow pop-ups to print this document.'); return; }
    printWindow.document.write(`<!doctype html><html><head><title>Customer Statement</title><style>${statementCss} @page{size:A4 portrait;margin:10mm} body{margin:0} .cs-legacy{font-size:10px;print-color-adjust:exact;-webkit-print-color-adjust:exact} .cs-legacy td,.cs-legacy th{padding:2px 3px} .cs-legacy .cs-name{font-size:15px} .cs-legacy .cs-info{break-inside:avoid} .cs-legacy thead{display:table-header-group} .cs-legacy tfoot{display:table-row-group} .cs-legacy tr{break-inside:avoid} .cs-legacy .cs-space{height:12px} .cs-print-watermark{position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:space-around;pointer-events:none;z-index:10;color:rgba(64,81,137,.12);font:700 28px Arial,sans-serif;letter-spacing:2px;text-align:center;overflow:hidden;print-color-adjust:exact;-webkit-print-color-adjust:exact}.cs-print-watermark span{display:block;max-width:100%;overflow:hidden;white-space:nowrap;transform:rotate(-35deg)} </style></head><body>${watermark}${copy.outerHTML}</body></html>`);
    printWindow.document.close();
    printWindow.focus();
    window.setTimeout(() => printWindow.print(), 250);
  }

if (!cp) return <div className="page-content"><div className="alert alert-warning">Select a company to view customer statements.</div></div>;
return <div className="page-content">
<style>{`.cs-card{border:1px solid var(--bs-border-color);border-radius:6px}.cs-card .card-body{padding:12px}.cs-table th,.cs-table td{font-size:12px;padding:7px 9px;vertical-align:middle}.cs-detail-grid th{width:24%;white-space:nowrap}.cs-selected{background-color:#fff3cd!important}.cs-follow-history{max-height:250px;overflow:auto}.cs-follow-date{flex-wrap:nowrap}.cs-calendar{min-width:34px;padding:0 9px;display:flex;align-items:center;justify-content:center;overflow:hidden}.cs-calendar input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}.cs-calendar input::-webkit-calendar-picker-indicator{position:absolute;inset:0;width:100%;height:100%;margin:0;cursor:pointer}.cs-calendar:focus-within{outline:2px solid #8091c9;outline-offset:-2px}
.cs-layout{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:16px;align-items:start;grid-template-areas:"list follow" "select follow" "statement follow"}
.cs-list{grid-area:list}.cs-follow{grid-area:follow}.cs-select{grid-area:select}.cs-statement{grid-area:statement}
.cs-layout>div{min-width:0}.cs-layout .card{margin-bottom:0}.cs-list-scroll{max-height:260px;overflow:auto}.cs-statement-scroll{max-height:420px;overflow:auto}.cs-follow-history{max-height:340px;overflow:auto}.cs-follow-item{position:relative;display:flex;align-items:center;gap:8px;min-width:0;padding:7px 6px 7px 14px;margin-left:5px;border-left:2px solid var(--bs-border-color,#dee2e6)}.cs-follow-item:before{content:'';position:absolute;left:-5px;top:50%;width:8px;height:8px;border-radius:50%;background:#405189;transform:translateY(-50%)}.cs-follow-item-date{flex:0 0 92px;white-space:nowrap;font-size:11px;color:var(--bs-secondary-color,#6c757d)}.cs-follow-item-remark{flex:1;min-width:0;margin:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px}.cs-list-scroll thead th{position:sticky;top:0;z-index:2;background:var(--bs-tertiary-bg,#f3f6f9)}.cs-list-scroll table{min-width:650px;width:100%}.cs-list-scroll th,.cs-list-scroll td{font-size:11px;padding:4px 5px}.cs-list-scroll td:first-child{width:100%;min-width:140px;overflow-wrap:anywhere}.cs-list-scroll .cs-action{text-align:center;width:34px}.cs-list-scroll .cs-icon-btn{width:28px;height:28px;padding:0;display:inline-flex;align-items:center;justify-content:center;font-size:14px}.cs-status{font-size:10px;font-weight:500;padding:4px 5px}.cs-export .btn{font-size:11px;padding:4px 7px}.cs-list-scroll td:not(:first-child),.cs-list-scroll th{white-space:nowrap}.cs-list-scroll .btn{padding:3px 7px;font-size:11px}.cs-table th,.cs-table td{padding:5px 7px}.cs-select-customer{min-width:0}.cs-statement .cs-detail-grid{min-width:570px}.cs-statement .cs-detail-grid th{width:auto}.cs-statement .cs-detail-grid td{overflow-wrap:anywhere}.cs-statement .cs-table{min-width:650px}.cs-company-heading{text-align:center;border-bottom:1px solid var(--bs-border-color);padding-bottom:8px;margin-bottom:10px}.cs-selected>td{background-color:#fff3cd!important;color:#333}
.cs-list-header{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.cs-list-header h5{white-space:nowrap}.cs-customer-search{flex:1 1 140px;min-width:120px;width:auto}.cs-list-header .cs-export{margin-left:auto}.cs-list-scroll .cs-sort{display:inline-flex;align-items:center;gap:3px;border:0;background:transparent;color:inherit;font:inherit;font-weight:inherit;padding:0;cursor:pointer;white-space:nowrap}.cs-sort i{font-size:12px}.cs-sort:focus-visible{outline:2px solid #405189;outline-offset:2px}

.cs-list .card-header{padding:14px 16px;border-bottom:0;gap:8px}.cs-list .card-body{padding:0 12px 12px}.cs-list-header h5{font-size:16px;font-weight:600}.cs-list-header .cs-customer-search{flex:1 1 120px;min-width:100px}.cs-list-header .cs-export{gap:6px!important}.cs-list .cs-export .btn{border:1px solid var(--bs-border-color,#dee2e6);border-radius:6px;padding:7px 8px;font-size:12px;white-space:nowrap;color:var(--bs-body-color)}
.cs-list-scroll .cs-table{table-layout:fixed;min-width:720px;border-collapse:collapse}.cs-list-scroll .cs-table th,.cs-list-scroll .cs-table td{font-size:12px;padding:6px 7px;vertical-align:middle;border-color:rgba(130,145,160,.13)}.cs-list-scroll .cs-table th{background:#e8eff4;color:#263746;font-weight:700}.cs-list-scroll .cs-table td:first-child{width:auto;min-width:0;white-space:normal;overflow-wrap:break-word}.cs-list-scroll .cs-table td:not(:first-child){white-space:normal;overflow-wrap:break-word}.cs-list-scroll .cs-table td:nth-child(n+3):nth-child(-n+6){white-space:nowrap}.cs-list-scroll .cs-table .cs-action{padding:4px 2px;text-align:center}.cs-list-scroll .cs-table .cs-icon-btn{width:28px;height:28px;padding:0;font-size:17px;border-radius:4px;line-height:1}.cs-list-scroll .cs-table .cs-status{display:block;width:100%;max-width:100px;padding:5px 4px;border-radius:3px;font-size:10px;font-weight:500;text-align:left;white-space:normal;line-height:1.2}.cs-list-scroll .cs-table .cs-sort{gap:1px;font-size:inherit}.cs-list-scroll .cs-table .cs-sort i{font-size:10px}.cs-list-scroll .cs-table tbody tr.table-danger>td{background-color:#fce1db;color:#332b29;box-shadow:none}.cs-list-scroll .cs-table tbody tr.cs-selected>td{background-color:#fff3cd!important;color:#333}.cs-list-scroll .cs-table tbody tr:not(.table-danger):not(.cs-selected):nth-child(odd)>td{background-color:var(--bs-tertiary-bg,#f5f7f9);box-shadow:none}

@media(max-width:991.98px){.cs-layout{grid-template-columns:minmax(0,1fr);grid-template-areas:"list" "select" "statement" "follow"}.cs-list-scroll{max-height:320px}.cs-statement-scroll{max-height:480px}}
`}</style>
<div className="container-fluid">
<PageHeading title={pageTitle} subtitle="Review customer statements, payments and follow-up history." onRefresh={() => setRefresh(value => value + 1)} refreshing={loading}/>
{!permission.canView ? <div className="alert alert-warning">You do not have permission to view Customer Statement.</div> : <>
<section className="card cs-card"><div className="card-body"><div className="row g-2 align-items-end">
<div className="col-md-6"><SearchableSelect id="cs-type" label="Type" options={statusOptions} value={type} onChange={setType} /></div>
<div className="col-md-6"><SearchableSelect id="cs-project" label="Project" options={projectOptions} value={project} onChange={setProject} /></div>
</div></div></section>
{error && <div className="alert alert-danger py-2" role="alert">{error}</div>}
<div className="cs-layout">
<div className="cs-list"><section className="card cs-card"><div className="card-header cs-list-header"><h5 className="card-title mb-0">Customers <span className="text-muted fs-12">({filtered.length})</span></h5><input className="form-control form-control-sm cs-customer-search" placeholder="Search customers..." aria-label="Search customers" value={search} onChange={event => setSearch(event.target.value)} /><div className="d-flex gap-1 flex-wrap cs-export">{[["Copy","ri-file-copy-line",copyCustomers],["Excel","ri-file-excel-2-line",exportCustomersExcel],["Export CSV","ri-download-2-line",exportCustomersCsv],["Print","ri-printer-line",printCustomers]].map(([label,icon,action]) => <button key={label} type="button" className="btn btn-outline-secondary btn-sm" disabled={exportDisabled} onClick={action}><i className={`${icon} me-1`} aria-hidden="true" />{label}</button>)}</div></div><div className="card-body"><div className="table-responsive cs-list-scroll"><table className="table table-sm table-bordered table-striped cs-table mb-0"><colgroup>{[27,9,11.5,11,11,6,5,5,14.5].map((width,index) => <col key={index} style={{width:`${width}%`}} />)}</colgroup><thead className="table-light"><tr>{sortableHeader("Customer Name", "CUST_DETAILS")}{sortableHeader("Plot No.", "PLOT_NO")}{sortableHeader("Total", "TOTAL_COST")}{sortableHeader("Paid", "TOTAL_PAID")}{sortableHeader("Balance", "BALANCE")}{sortableHeader("EMI", "EMI_DUE_MONTH")}<th className="cs-action" title="View">View</th><th className="cs-action" title="Follow Up">F/U</th><th>Status</th></tr></thead><tbody>
{loading ? <tr><td colSpan="9" className="text-center py-4"><span className="spinner-border spinner-border-sm me-2" role="status" />Loading customers...</td></tr> : filtered.length ? filtered.map(row => <tr key={fmt(row.SRNO)} className={`${fmt(row.PURCHASE_CODE) === '2' || fmt(row.PURCHASE_CODE) === '3' ? 'table-danger ' : ''}${fmt(row.SRNO) === selectedSrno ? 'cs-selected' : ''}`}><td>{fmt(row.CUST_DETAILS)}</td><td>{fmt(row.PLOT_NO)}</td><td>{money(row.TOTAL_COST)}</td><td>{money(row.TOTAL_PAID)}</td><td>{money(row.BALANCE)}</td><td>{fmt(row.EMI_DUE_MONTH)}</td><td className="cs-action"><button type="button" title="View customer statement" aria-label="View customer statement" className={`btn btn-sm cs-icon-btn ${fmt(row.SRNO) === selectedSrno ? 'btn-warning' : 'btn-primary'}`} onClick={() => loadCustomerDetails(row)}><i className="ri-eye-line" aria-hidden="true" /></button></td><td className="cs-action"><button type="button" title="Follow Up" aria-label="Follow Up" className="btn btn-soft-primary btn-sm cs-icon-btn" onClick={() => { loadCustomerDetails(row); document.getElementById("cs-follow-panel")?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }}><i className="ri-chat-3-line" aria-hidden="true" /></button></td><td>{statusBadge(row.SSTATUS)}</td></tr>) : <tr><td colSpan="9" className="text-center text-muted py-4">No customers found for the selected filters.</td></tr>}
</tbody>{filtered.length > 0 && <tfoot><tr className="text-danger fw-bold"><td colSpan="2">Total</td><td>{money(listTotals.cost)}</td><td>{money(listTotals.paid)}</td><td>{money(listTotals.balance)}</td><td colSpan="4" /></tr></tfoot>}</table></div></div></section></div>
<div className="cs-select"><section className="card cs-card"><div className="card-body d-flex align-items-end gap-2">
<div className="flex-grow-1 cs-select-customer"><SearchableSelect id="cs-customer" label="Customer" options={customerOptions} value={selectedSrno} disabled={!rows.length} onChange={value => { const row = rows.find(item => fmt(item.SRNO) === value); if (row) loadCustomerDetails(row); }} /></div>
<button type="button" className="btn btn-primary" onClick={printStatement} disabled={!selected || detailsLoading || !statement.details.length}><i className="ri-printer-line me-1" />Print</button>
</div></section></div>
<div className="cs-statement"><section className="card cs-card"><div className="card-header d-flex align-items-center"><h5 className="card-title mb-0 flex-grow-1">Statement Details</h5>{detailsLoading && <span className="text-muted small"><span className="spinner-border spinner-border-sm me-1" />Loading details...</span>}</div><div className="card-body cs-statement-scroll">
{!selected ? <div className="text-center text-muted py-4">Select a customer to view statement details.</div> : <>
<style>{statementCss}</style><div className="cs-legacy" id="cs-statement-document">
<table className="cs-info"><tbody>
<tr><td colSpan="6" className="cs-name">{statementCompanyName}</td></tr>
<tr><td colSpan="6" className="cs-address">{fmt(selectedCompanyAddress || masters.company.address)}</td></tr>
<tr><td colSpan="6" className="cs-space" /></tr>
<tr><td colSpan="6">Customer Name : <strong>{fmt(selectedDetails.CUST_DETAILS || selected.CUST_DETAILS)}</strong></td></tr>
<tr><td colSpan="6">Address : <strong>{fmt(selectedDetails.ADDR || selectedDetails.ADDRESS || selected.ADDR)}</strong></td></tr>
<tr><td colSpan="6" className="cs-space" /></tr>
<tr><td>Contact No.</td><td colSpan="5">{fmt(selectedDetails.MOBILE_NO || selected.MOBILE_NO)}</td></tr>
<tr><td>Project</td><td>{fmt(selectedDetails.PROJECT_NAME)}</td><td>Plot No.</td><td>{fmt(selectedDetails.PLOT_NO || selected.PLOT_NO)}</td><td>Area * Rate</td><td>{fmt(selectedDetails.RATE_AREA_SQ_FT)}</td></tr>
<tr><td>Mauja</td><td>{fmt(selectedDetails.MAUJA)}</td><td>P.H.N.</td><td>{fmt(selectedDetails.PHN)}</td><td>Khasara</td><td>{fmt(selectedDetails.KHASARA)}</td></tr>
<tr><td>Taluka</td><td>{fmt(selectedDetails.TALUKA)}</td><td>District</td><td>{fmt(selectedDetails.DISTRICT)}</td><td>Agr.Date</td><td>{date(selectedDetails.AGREEMENT_DATE)}</td></tr>
<tr><td>Executive</td><td className="cs-exec">{fmt(selectedDetails.EXECUTIVE_DTL)}</td><td>EMI Amount</td><td>{fmt(selectedDetails.EMI_AMT)}</td><td>Last Date</td><td>{date(selectedDetails.LAST_DATE)}</td></tr>
<tr><td>Remark</td><td colSpan="5" className="cs-remark">{fmt(selectedDetails.REMARK)}</td></tr>
</tbody></table>
<table className="cs-transactions"><colgroup>{[5,10,28,13,23,7,7,7].map((width,index) => <col key={index} style={{width:`${width}%`}} />)}</colgroup><thead><tr><th>Sr.No.</th><th>Date</th><th>Particular</th><th>Rec.No.</th><th>Remark</th><th>Debit</th><th>Credit</th><th>Balance</th></tr></thead><tbody>
{transactions.length ? transactions.map((item, index) => <tr key={`${fmt(item.SRNO)}-${index}`}><td>{fmt(item.SRNOXT || index + 1)}</td><td>{date(item.SHOW_DATE)}</td><td>{fmt(item.REMARK)}</td><td>{item.RECEIPT_NO ? <button type="button" className="btn btn-link btn-sm p-0 cs-receipt" onClick={() => openReceipt(item)}>{fmt(item.RECEIPT_NO)}</button> : ''}</td><td>{fmt(item.NARRATION)}</td><td className="cs-num">{money(item.DR)}</td><td className="cs-num">{money(item.CR)}</td><td className="cs-num">{money(item.BALANCE)}</td></tr>) : <tr><td colSpan="8" className="text-center text-muted">No transactions found.</td></tr>}
</tbody><tfoot><tr ><td colSpan="5" className="cs-num">Total:</td><td className="cs-num">{money(transactionTotals.debit)}</td><td className="cs-num">{money(transactionTotals.credit)}</td><td /></tr></tfoot></table></div>
</>}</div></section></div>
<div className="cs-follow" id="cs-follow-panel"><section className="card cs-card"><div className="card-header"><h5 className="card-title mb-0">Customer Follow-Up</h5></div><div className="card-body">
{!selected ? <div className="text-muted small">Select a customer to add a follow-up.</div> : <>
<div className="row g-2 small mb-2"><div className="col-sm-6"><strong>Customer:</strong> {fmt(selected.CUST_DETAILS || selectedDetails.CUST_DETAILS)}</div><div className="col-sm-6"><strong>Contact No.:</strong> {fmt(selected.MOBILE_NO || selectedDetails.MOBILE_NO)}</div><div className="col-sm-6"><strong>Optional Contact No.:</strong> {fmt(selected.OPTION_CONTACT_NO || selectedDetails.OPTION_CONTACT_NO)}</div><div className="col-sm-6"><strong>Plot No.:</strong> {fmt(selected.PLOT_NO || selectedDetails.PLOT_NO)}</div></div>
{canAddFollowUp && <><div className="row g-2 align-items-end"><div className="col-12"><label className="form-label" htmlFor="cs-follow-remark">Remark <span className="text-danger">*</span></label><textarea id="cs-follow-remark" className="form-control form-control-sm" rows="2" value={remark} onChange={event => setRemark(event.target.value)} maxLength={1000} /></div><div className="col-12"><label className="form-label" htmlFor="cs-follow-date">Follow-up Date <span className="text-danger">*</span></label><div className="input-group input-group-sm cs-follow-date"><input id="cs-follow-date" type="text" inputMode="numeric" autoComplete="off" placeholder="DD/MM/YYYY" maxLength={10} className={`form-control${followDateText.length >= 10 && !validIsoDate(followDateText) ? ' is-invalid' : ''}`} value={followDateText} onChange={event => { const value = event.target.value; setFollowDateText(value); setFollowDate(validIsoDate(value)); }} onBlur={() => { const value = validIsoDate(followDateText); if (value) setFollowDateText(date(value)); }} /><span className="input-group-text cs-calendar position-relative" title="Open calendar"><i className="ri-calendar-line" aria-hidden="true" /><input type="date" aria-label="Calendar for Follow-up Date" value={followDate} onClick={event => { try { event.currentTarget.showPicker?.(); } catch { } }} onChange={event => { setFollowDate(event.target.value); setFollowDateText(date(event.target.value)); }} /></span></div></div><div className="col-12 d-grid"><button type="button" className="btn btn-primary btn-sm" onClick={submitFollowUp} disabled={saving || detailsLoading}>{saving ? <><span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />Submitting...</> : 'Submit Follow-Up'}</button></div></div></>}
</>}
<div className="cs-history mt-3 pt-3 border-top">
<h6 className="card-title mb-2">Follow-Up History ({followUps.length})</h6>
{detailsLoading ? <div className="small text-muted" role="status"><span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />Loading follow-up history...</div> : followUps.length ? <div className="cs-follow-history" tabIndex={0} aria-label="Scrollable follow-up history">{followUps.map((item,index) => <article key={`${fmt(item.TDATE)}-${index}`} className="cs-follow-item"><div className="cs-follow-item-date"><i className="ri-calendar-event-line me-1" aria-hidden="true" />{date(item.TDATE)}</div><p className="cs-follow-item-remark" title={fmt(item.REMARK)}>{fmt(item.REMARK) || '—'}</p></article>)}</div> : <div className="small text-muted">No follow-up history found.</div>}
</div>
</div></section></div>
</div>
</>}
</div>
<PaymentReceiptModal open={Boolean(receiptSrno)} cpCode={cp} srno={receiptSrno} statement={selectedDetails} plot={selected || {}} logoUrl={companySelection?.selected?.LOGO || companySelection?.selected?.logo || masters.company.logo || ''} companyName={statementCompanyName} companyAddress={selectedCompanyAddress || masters.company.address || ''} companyPhone={masters.company.phone || ''} companyWebsite={masters.company.website || ''} onClose={() => setReceiptSrno('')} />
</div>;
}
