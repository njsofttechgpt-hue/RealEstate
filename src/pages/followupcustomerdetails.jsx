import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useToastState } from '../utils/toastState.js';
import SearchableSelect from '../components/SearchableSelect.jsx';
import PaymentReceiptModal from '../components/PaymentReceiptModal.jsx';
import { getPagePermission } from '../services/pagePermission.js';
import { getFollowUpPageData, getFollowUpRows, getFollowUpDetails, saveFollowUp } from '../services/sacchidanandApi.js';
import { confirmAction, showLoadingAlert } from '../utils/confirmation.js';

export const menuId = 55;
const fmt = value => value == null ? '' : String(value);
const norm = row => Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key.toUpperCase(), value]));
const localToday = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};
function validIsoDate(value) {
  const match = fmt(value).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return '';
  const [, year, month, day] = match.map(Number);
  const parsed = new Date(year, month - 1, day);
  return parsed.getFullYear() === year && parsed.getMonth() === month - 1 && parsed.getDate() === day ? value : '';
}
function iso(value) {
  const source = fmt(value).trim();
  const ymd = source.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  const dmy = source.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (ymd) return validIsoDate(`${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`);
  if (dmy) return validIsoDate(`${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`);
  return '';
}
const date = value => {
  const parsed = iso(value);
  return parsed ? `${parsed.slice(8, 10)}/${parsed.slice(5, 7)}/${parsed.slice(0, 4)}` : fmt(value);
};
const amount = value => {
  const parsed = Number(fmt(value).replace(/,/g, '').trim());
  return Number.isFinite(parsed) ? parsed : 0;
};
const money = value => amount(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const display = value => fmt(value).trim() || '—';
const emptyDetails = () => ({ details: {}, transactions: [], history: [] });
const periods = ['All', 'Yesterday', 'Today', 'Tomorrow'];

export default function FollowupdetailsPage({ companySelection, menuList = [] }) {
  const cp = fmt(companySelection?.selected?.code);
  const permission = getPagePermission(menuList, menuId);
  if (!cp || !permission.canView) return (
    <div className="page-content"><div className="container-fluid"><div className="alert alert-warning">
      {!cp ? 'Select a company to view follow-ups.' : 'You do not have permission to view Follow-Up Details.'}
    </div></div></div>
  );
  return <FollowUpWorkspace key={cp} cp={cp} companySelection={companySelection} permission={permission} />;
}

function FollowUpWorkspace({ cp, companySelection, permission }) {
  const pageTitle = permission.name || 'Follow-Up Customer Details';
  const [masters, setMasters] = useState({ statuses: [], projects: [] });
  const [mastersLoading, setMastersLoading] = useState(false);
  const [type, setType] = useState('0');
  const [project, setProject] = useState('0');
  const [period, setPeriod] = useState('Today');
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState({ key: '', direction: 'asc' });
  const [selected, setSelected] = useState(null);
  const [details, setDetails] = useState(emptyDetails);
  const [rowsLoading, setRowsLoading] = useState(false);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [remark, setRemark] = useState('');
  const [followDate, setFollowDate] = useState(localToday);
  const [followDateText, setFollowDateText] = useState(() => date(localToday()));
  const [error, setError] = useToastState('', 'error');
  const [mastersError, setMastersError] = useToastState('', 'error');
  const [printError, setPrintError] = useToastState('', 'error');
  const [detailsError, setDetailsError] = useToastState('', 'error');
  const [rowsError, setRowsError] = useToastState('', 'error');
  const [notice, setNotice] = useToastState('', 'success');
  const [receiptSrno, setReceiptSrno] = useState('');
  const rowsRequest = useRef(null);
  const detailsRequest = useRef(null);
  const savingRef = useRef(false);
  const activeRef = useRef(true);
  const statementRef = useRef(null);
  const followupRef = useRef(null);
  const remarkRef = useRef(null);

  useEffect(() => {
    if (!cp || !permission.canView) return undefined;
    const controller = new AbortController();
    setMastersLoading(true);
    setMastersError('');
    getFollowUpPageData(cp, controller.signal)
      .then(result => {
        if (controller.signal.aborted) return;
        setMasters({ statuses: (result.statuses || []).map(norm), projects: (result.projects || []).map(norm) });
      })
      .catch(requestError => { if (!controller.signal.aborted && requestError.name !== 'AbortError') setMastersError(requestError.message || 'Unable to load filters.'); })
      .finally(() => { if (!controller.signal.aborted) setMastersLoading(false); });
    return () => controller.abort();
  }, [cp, permission.canView]);

  const loadRows = useCallback(async (signal, { preserveRows = false } = {}) => {
    if (!cp || !permission.canView) return;
    if (!preserveRows) setRowsLoading(true);
    setRowsError('');
    try {
      const result = await getFollowUpRows(cp, type, project, period, signal);
      if (!signal.aborted) setRows((result || []).map(norm));
    } catch (requestError) {
      if (!signal.aborted && requestError.name !== 'AbortError') {
        if (!preserveRows) setRows([]);
        setRowsError(requestError.message || 'Unable to load follow-up customers.');
      }
    } finally {
      if (!signal.aborted && !preserveRows) setRowsLoading(false);
    }
  }, [cp, permission.canView, type, project, period]);

  useEffect(() => {
    if (!cp || !permission.canView) return undefined;
    const controller = new AbortController();
    rowsRequest.current?.abort();
    rowsRequest.current = controller;
    setRows([]);
    setSelected(null);
    setDetailsError('');
    setPrintError('');
    setReceiptSrno('');
    setNotice('');
    setError('');
    setDetails(emptyDetails());
    setDetailsLoading(false);
    setRemark('');
    detailsRequest.current?.abort();
    loadRows(controller.signal);
    return () => controller.abort();
  }, [cp, permission.canView, loadRows]);

  useEffect(() => {
    activeRef.current = true;
    return () => {
      activeRef.current = false;
      rowsRequest.current?.abort();
      detailsRequest.current?.abort();
    };
  }, []);

  const refreshRows = useCallback((options) => {
    rowsRequest.current?.abort();
    const controller = new AbortController();
    rowsRequest.current = controller;
    return loadRows(controller.signal, options);
  }, [loadRows]);

  const loadCustomerDetails = useCallback(async (row, { preserveRemark = false, preserveData = false } = {}) => {
    const customer = norm(row);
    const srno = fmt(customer.SRNO);
    if (!srno) return;
    detailsRequest.current?.abort();
    const controller = new AbortController();
    detailsRequest.current = controller;
    setSelected(customer);
    if (!preserveData) setDetails(emptyDetails());
    setDetailsError('');
    setPrintError('');
    setReceiptSrno('');
    setError('');
    setNotice('');
    if (!preserveRemark) {
      setRemark('');
      const today = localToday();
      setFollowDate(today);
      setFollowDateText(date(today));
    }
    if (!preserveData) setDetailsLoading(true);
    try {
      const result = await getFollowUpDetails(cp, srno, controller.signal);
      if (!controller.signal.aborted) {
        const history = (result.followUps || []).map(norm);
        setDetails({
          details: norm((result.details || [])[0] || customer),
          transactions: (result.transactions || []).map(norm),
          history
        });
      }
    } catch (requestError) {
      if (!controller.signal.aborted && requestError.name !== 'AbortError') {
        const message = requestError.message || 'Unable to load customer details.';
        if (preserveData) setError(message);
        else setDetailsError(message);
      }
    } finally {
      if (!controller.signal.aborted && !preserveData) setDetailsLoading(false);
    }
  }, [cp]);

  const statusOptions = [{ value: '0', label: 'All' }, ...masters.statuses.map(item => ({ value: fmt(item.SRNO), label: fmt(item.NAME) }))];
  const projectOptions = [{ value: '0', label: 'All Projects' }, ...masters.projects.map(item => ({ value: fmt(item.PROJECT_CODE || item.SRNO), label: fmt(item.NAME || item.PROJECT_NAME) }))];
  const filteredRows = useMemo(() => {
    const terms = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const filtered = rows.filter(row => {
      const value = `${row.CUST_DTL || row.CUST_DETAILS || ''} ${row.PLOT_NO || ''} ${row.REMARK || ''} ${row.MOBILE_NO || ''}`.toLowerCase();
      return terms.every(term => value.includes(term));
    });
    if (!sort.key) return filtered;
    const numericKeys = ['TOTAL_COST', 'TOTAL_PAID', 'BALANCE'];
    const valueOf = row => sort.key === 'FOLLOW_DATE'
      ? iso(row.FOLLOW_DATE || row.TDATE) || fmt(row.FOLLOW_DATE || row.TDATE)
      : row[sort.key] || '';
    return filtered.sort((left, right) => {
      const leftValue = valueOf(left), rightValue = valueOf(right);
      const result = numericKeys.includes(sort.key)
        ? amount(leftValue) - amount(rightValue)
        : fmt(leftValue).localeCompare(fmt(rightValue), undefined, { numeric: true, sensitivity: 'base' });
      return sort.direction === 'asc' ? result : -result;
    });
  }, [rows, search, sort]);
  const totals = useMemo(() => filteredRows.reduce((acc, row) => ({
    cost: acc.cost + amount(row.TOTAL_COST),
    paid: acc.paid + amount(row.TOTAL_PAID),
    balance: acc.balance + amount(row.BALANCE)
  }), { cost: 0, paid: 0, balance: 0 }), [filteredRows]);
  const transactionTotals = useMemo(() => details.transactions.reduce((acc, row) => ({
    debit: acc.debit + amount(row.DR),
    credit: acc.credit + amount(row.CR)
  }), { debit: 0, credit: 0 }), [details.transactions]);
  const customer = details.details;
  const selectedSrno = fmt(selected?.SRNO);
  const statementCompanyName = fmt(customer.FULL_NAME || customer.COMPANY_NAME || customer.COMPANY_DTL || companySelection?.selected?.FULL_NAME || companySelection?.selected?.companyName || companySelection?.selected?.name || companySelection?.selected?.label || 'Customer Statement').trim();
  const statementCompanyAddress = fmt(customer.COMPANY_ADDRESS || customer.CP_ADDRESS || customer.CPADDR || companySelection?.selected?.ADDRESS || companySelection?.selected?.address).trim();

  async function submitFollowUp(event) {
    event?.preventDefault();
    if (savingRef.current || detailsLoading || detailsError) return;
    if (!permission.canEdit) return setError('You do not have permission to add a follow-up.');
    if (!selectedSrno) return setError('Select a customer first.');
    if (!remark.trim()) return setError('Please enter a follow-up remark.');
    if (!validIsoDate(followDate)) return setError('Please select a valid follow-up date.');
    if (!await confirmAction('Are you sure you want to update this follow-up remark?')) return;
    savingRef.current = true;
    setSaving(true);
    setError('');
    setNotice('');
    const closeLoading = showLoadingAlert('Updating follow-up...');
    try {
      const result = await saveFollowUp(selectedSrno, remark.trim(), followDate);
      if (!activeRef.current) return;
      setRemark('');
      await Promise.all([
        loadCustomerDetails(selected, { preserveRemark: true, preserveData: true }),
        refreshRows({ preserveRows: true })
      ]);
      if (activeRef.current) setNotice(result?.message || 'Remark updated successfully.');
    } catch (requestError) {
      if (activeRef.current) setError(requestError.message || 'Unable to save follow-up.');
    } finally {
      closeLoading();
      savingRef.current = false;
      if (activeRef.current) setSaving(false);
    }
  }

  function openCustomer(row, target) {
    if (savingRef.current) return;
    loadCustomerDetails(row);
    const panel = target === 'followup' ? followupRef.current : statementRef.current;
    panel?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (target === 'followup' && permission.canEdit) remarkRef.current?.focus({ preventScroll: true });
  }

  function printStatement() {
    const source = document.getElementById('fu-statement-document');
    if (!source || detailsLoading || detailsError || !selected) return;
    setPrintError('');
    const printWindow = window.open('', '_blank');
    if (!printWindow) { setPrintError('Allow pop-ups to print the customer statement.'); return; }
    printWindow.opener = null;
    const copy = source.cloneNode(true);
    copy.querySelectorAll('button').forEach(button => button.replaceWith(document.createTextNode(button.textContent)));
    printWindow.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Customer Statement</title><style>
      @page{size:A4 portrait;margin:12mm}body{font:11px Arial,sans-serif;color:#222}
      table{width:100%;border-collapse:collapse;margin:12px 0;table-layout:auto}
      td,th{border:1px solid #aaa;padding:6px;text-align:left;vertical-align:top;overflow-wrap:anywhere}
      th{background:#f0f2f5}thead{display:table-header-group}tr{break-inside:avoid}
      .text-end{text-align:right}.fu-company{text-align:center;margin-bottom:14px}.fu-company h2{font-size:18px;margin:0 0 6px}
      .fu-company p{margin:4px}.fu-fields{display:grid;grid-template-columns:1fr 1fr;border-top:1px solid #aaa;border-left:1px solid #aaa}
      .fu-field{padding:6px;border-right:1px solid #aaa;border-bottom:1px solid #aaa;break-inside:avoid;overflow-wrap:anywhere}
      .fu-field strong{display:block;font-size:10px;margin-bottom:3px}.fu-wide{grid-column:1/-1}
      .fu-transaction-title{margin:16px 0 0;font-weight:bold}.fu-scroll{overflow:visible}tfoot{display:table-row-group}
 .fu-legacy-statement{width:100%;border-collapse:collapse;table-layout:fixed;border:1px solid #999;font:11px Arial,sans-serif;color:#222;background:#fff;margin:0 0 6px}.fu-legacy-statement col{width:16.6667%}.fu-legacy-statement td,.fu-legacy-statement th{border:0;border-bottom:1px solid #aaa;padding:2px 4px;line-height:1.25;text-align:left;vertical-align:middle;font-weight:400;overflow-wrap:anywhere;background:#fff}.fu-legacy-statement .fu-legacy-company{font-size:16px;font-weight:700;text-align:center;padding:3px}.fu-legacy-statement .fu-legacy-address{text-align:center;font-weight:600;font-size:11px}.fu-legacy-statement .fu-legacy-spacer{height:14px;padding:0}
    </style></head><body>${copy.outerHTML}</body></html>`);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  }

  const name = display(customer.CUST_DETAILS || selected?.CUST_DTL || selected?.CUST_DETAILS);
  const statementRows = selected ? [
    [['Project', customer.PROJECT_NAME || selected.PROJECT_NAME], ['Plot No.', customer.PLOT_NO || selected.PLOT_NO], ['Area * Rate', customer.RATE_AREA_SQ_FT]],
    [['Mauja', customer.MAUJA], ['P.H.N.', customer.PHN], ['Khasara', customer.KHASARA]],
    [['Taluka', customer.TALUKA], ['District', customer.DISTRICT], ['Agr.Date', iso(customer.AGREEMENT_DATE) || fmt(customer.AGREEMENT_DATE)]],
    [['Executive', customer.EXECUTIVE_DTL], ['EMI Amount', customer.EMI_AMT], ['Last Date', date(customer.LAST_DATE)]]
  ] : [];
  function toggleSort(key) {
    setSort(current => ({ key, direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc' }));
  }
  function sortableHeader(label, key, className = '') {
    const active = sort.key === key;
    return <th scope="col" className={className} aria-sort={active ? sort.direction === 'asc' ? 'ascending' : 'descending' : 'none'}>
      <button type="button" className={`fu-sort ${className}`} onClick={() => toggleSort(key)} title={`Sort ${label}`}>
        {label}<i aria-hidden="true" className={active ? (sort.direction === 'asc' ? 'ri-arrow-up-s-line' : 'ri-arrow-down-s-line') : 'ri-arrow-up-down-line'} />
      </button>
    </th>;
  }

  return (
    <div className="page-content fu-page">
      <style>{`
        .fu-page{--fu-border:var(--bs-border-color,#e2e6ed);--fu-muted:var(--bs-secondary-color,#667085);--fu-surface:var(--bs-card-bg,var(--bs-body-bg,#fff));--fu-subtle:var(--bs-tertiary-bg,#f6f8fb);--fu-primary:var(--bs-primary,#405189)}
        .fu-page .fu-container{display:grid;gap:16px;min-width:0}
        .fu-page .fu-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
        .fu-page .fu-heading h1{font-size:17px;font-weight:600;line-height:1.2;margin:0 0 4px}
        .fu-page .fu-subtitle{font-size:12px;color:var(--fu-muted);margin:0}
        .fu-page .fu-card{border:1px solid var(--fu-border);border-radius:10px;box-shadow:0 2px 8px rgba(20,35,60,.04);margin:0;min-width:0;background:var(--fu-surface)}
        .fu-page .fu-card>.card-header{background:transparent;border-bottom:1px solid var(--fu-border);padding:14px 16px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
        .fu-page .fu-card>.card-body{padding:16px;min-width:0}
        .fu-page .fu-title{font-size:15px;font-weight:650;margin:0}
        .fu-page .fu-filter-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.4fr) minmax(0,1.5fr);gap:16px;align-items:end}
        .fu-page .fu-filter-grid>*{min-width:0}
        .fu-page .fu-periods{display:flex;gap:4px;padding:4px;border:1px solid var(--fu-border);background:var(--fu-subtle);border-radius:7px}
        .fu-page .fu-periods button{flex:1;white-space:nowrap;font-size:12px;padding:7px 8px}
        .fu-page .fu-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
        .fu-page .fu-stat{padding:14px 16px;display:flex;flex-direction:row;align-items:center;gap:12px}
        .fu-page .fu-stat-icon{width:38px;height:38px;border-radius:9px;display:grid;place-items:center;flex-shrink:0;font-size:19px;background:var(--fu-subtle);color:var(--fu-primary)}
        .fu-page .fu-stat-value{font-size:clamp(15px,1.45vw,22px);font-weight:700;font-variant-numeric:tabular-nums;overflow-wrap:anywhere;line-height:1.3}
        .fu-page .fu-stat-label{font-size:11px;font-weight:600;color:var(--fu-muted);margin-bottom:4px}
        .fu-page .fu-search{width:min(100%,340px)}
        .fu-page .fu-scroll{max-width:100%;overflow:auto;overscroll-behavior-x:contain}
        .fu-page .fu-list-scroll{max-height:430px}
        .fu-page .fu-table{margin:0;--bs-table-bg:transparent;font-size:12px}
        .fu-page .fu-table th,.fu-page .fu-table td{padding:10px 12px;vertical-align:middle;border-color:var(--fu-border)}
        .fu-page .fu-table thead th{font-size:11px;font-weight:650;white-space:nowrap;background:var(--fu-subtle);position:sticky;top:0;z-index:1}
        .fu-page .fu-sort{display:inline-flex;align-items:center;gap:4px;padding:0;border:0;background:transparent;color:inherit;font:inherit;font-weight:inherit;white-space:nowrap;cursor:pointer}
        .fu-page .fu-sort:focus-visible{outline:2px solid var(--fu-primary);outline-offset:2px}
        .fu-page .fu-sort.text-end{justify-content:flex-end;width:100%}
        .fu-page .fu-list-table{min-width:940px}
        .fu-page .fu-ledger-table{min-width:760px}
        .fu-page .fu-table tfoot td{background:var(--fu-subtle);font-weight:700}
        .fu-page .fu-list-table .fu-remark-cell{min-width:140px;max-width:280px;white-space:normal;overflow-wrap:anywhere}
        .fu-page .fu-name-cell{min-width:160px;max-width:260px;overflow-wrap:anywhere}
        .fu-page .fu-money{white-space:nowrap;text-align:right;font-variant-numeric:tabular-nums}
        .fu-page .fu-selected>td{background:rgba(64,81,137,.10)!important;box-shadow:none}
        .fu-page .fu-selected>td:first-child{box-shadow:inset 3px 0 0 var(--fu-primary)}
        .fu-page .fu-cancelled>td{background:rgba(220,53,69,.07)}
        .fu-page .fu-cancelled.fu-selected>td{background:rgba(220,53,69,.13)!important}
        .fu-page .fu-bottom{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:10px 16px;border-top:1px solid var(--fu-border);color:var(--fu-muted);font-size:11px}
        .fu-page .fu-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(300px,340px);gap:16px;align-items:start}
        .fu-page .fu-grid>*{min-width:0;scroll-margin-top:100px}
        .fu-page .fu-side{display:grid;gap:16px}
        .fu-page .fu-empty{padding:30px 16px;text-align:center;color:var(--fu-muted);font-size:13px}
        .fu-page .fu-empty>i{display:block;font-size:30px;margin-bottom:8px;opacity:.7}
        .fu-page .fu-company{text-align:center;padding:4px 8px 15px;border-bottom:1px solid var(--fu-border);margin-bottom:16px}
        .fu-page .fu-company h2{font-size:18px;font-weight:700;margin:0 0 5px;overflow-wrap:anywhere}
        .fu-page .fu-company p{font-size:12px;color:var(--fu-muted);margin:0;overflow-wrap:anywhere}
        .fu-page .fu-fields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0;border:1px solid var(--fu-border);border-radius:7px;overflow:hidden}
        .fu-page .fu-field{padding:10px 12px;min-width:0;overflow-wrap:anywhere;border-bottom:1px solid var(--fu-border)}
        .fu-page .fu-field strong{display:block;font-size:11px;font-weight:600;color:var(--fu-muted);margin-bottom:3px}
        .fu-page .fu-field span{font-size:13px;font-weight:500}
        .fu-page .fu-wide{grid-column:1/-1}
        .fu-page .fu-transaction-title{margin:18px 0 10px;font-size:13px;font-weight:650}
        .fu-page .fu-customer-box{border:1px solid var(--fu-border);background:var(--fu-subtle);border-radius:7px;padding:12px;margin-bottom:16px;overflow-wrap:anywhere}
        .fu-page .fu-customer-box h3{font-size:15px;margin:0 0 10px}
        .fu-page .fu-customer-box small{display:block;color:var(--fu-muted);font-size:11px}
        .fu-page .fu-history-scroll{max-height:340px;overflow:auto}
        .fu-page .fu-history-item{position:relative;display:flex;align-items:center;gap:8px;min-width:0;padding:7px 6px 7px 16px;margin-left:5px;border-left:2px solid var(--fu-border);overflow-wrap:anywhere}
        .fu-page .fu-history-item:before{content:'';position:absolute;left:-5px;top:50%;width:8px;height:8px;border-radius:50%;background:var(--fu-primary);transform:translateY(-50%)}
        .fu-page .fu-history-item .fu-subtitle{flex:0 0 92px;white-space:nowrap;font-size:11px}
        .fu-page .fu-history-item p{flex:1;min-width:0;margin:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px}
        .fu-page .fu-calendar{position:relative;min-width:42px;display:flex;align-items:center;justify-content:center;overflow:hidden}
        .fu-page .fu-calendar input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}
        .fu-page .fu-calendar input::-webkit-calendar-picker-indicator{position:absolute;inset:0;width:100%;height:100%;margin:0;cursor:pointer}
        .fu-page .fu-calendar:focus-within{outline:2px solid var(--fu-primary);outline-offset:-2px}
        @media(max-width:1250px){.fu-page .fu-filter-grid{grid-template-columns:1fr 1fr}.fu-page .fu-filter-grid>div:last-child{grid-column:1/-1}.fu-page .fu-periods{max-width:480px}.fu-page .fu-stats{grid-template-columns:repeat(2,minmax(0,1fr))}}
        @media(max-width:1100px){.fu-page .fu-grid{grid-template-columns:minmax(0,1fr)}.fu-page .fu-side{grid-template-columns:repeat(2,minmax(0,1fr))}}
        @media(max-width:650px){.fu-page .fu-filter-grid,.fu-page .fu-side{grid-template-columns:minmax(0,1fr)}.fu-page .fu-fields{grid-template-columns:repeat(2,minmax(0,1fr))}.fu-page .fu-stat{padding:10px;gap:8px}.fu-page .fu-stat-icon{display:none}.fu-page .fu-card>.card-header,.fu-page .fu-card>.card-body{padding:12px}.fu-page .fu-heading h1{font-size:17px}.fu-page .fu-search{width:100%}}

        .fu-page .fu-grid{grid-template-columns:minmax(0,2fr) minmax(300px,1fr);grid-template-areas:"list form" "statement form";align-items:stretch;gap:12px}
        .fu-page .fu-list-panel{grid-area:list;overflow:hidden}.fu-page .fu-form-panel{grid-area:form}.fu-page .fu-statement-panel{grid-area:statement}
        .fu-page .fu-container{gap:12px}.fu-page .fu-card>.card-header{padding:10px 12px}.fu-page .fu-card>.card-body{padding:12px}
        .fu-page .fu-list-scroll{max-height:330px}.fu-page .fu-list-table{min-width:760px}.fu-page .fu-table th,.fu-page .fu-table td{padding:6px 7px;font-size:11px}.fu-page .fu-list-table .fu-remark-cell{min-width:100px;max-width:190px}.fu-page .fu-name-cell{min-width:120px;max-width:190px}
        .fu-page .fu-stat{padding:8px 12px}.fu-page .fu-stat-icon{width:30px;height:30px}.fu-page .fu-stat-value{font-size:16px}.fu-page .fu-stat-label{margin-bottom:1px}
        .fu-page .fu-stat-skeleton{display:inline-block;width:min(100%,120px);height:18px;border-radius:4px;background:linear-gradient(90deg,#e9ecef 25%,#f8f9fa 50%,#e9ecef 75%);background-size:200% 100%;animation:fu-stat-shimmer 1.25s ease-in-out infinite}
        @keyframes fu-stat-shimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}
        [data-bs-theme="dark"] .fu-page .fu-stat-skeleton{background:linear-gradient(90deg,#343a40 25%,#495057 50%,#343a40 75%);background-size:200% 100%}
        @media(prefers-reduced-motion:reduce){.fu-page .fu-stat-skeleton{animation:none}}
        .fu-page .fu-form-panel .card-header{border-top:3px solid var(--fu-primary);border-radius:10px 10px 0 0}.fu-page .fu-customer-box{padding:10px;margin-bottom:10px}.fu-page .fu-form-panel textarea{min-height:72px;resize:vertical}.fu-page .fu-form-panel .mb-3{margin-bottom:10px!important}
        .fu-page .fu-statement-panel>.card-body{max-height:420px;overflow:auto}.fu-page .fu-field{padding:6px 9px}.fu-page .fu-company{padding:2px 4px 8px;margin-bottom:8px}.fu-page .fu-history-scroll{max-height:370px}
        @media(max-width:1000px){.fu-page .fu-grid{grid-template-columns:minmax(0,1fr);grid-template-areas:"list" "form" "statement"}.fu-page .fu-statement-panel>.card-body{max-height:none}}
         .fu-legacy-statement{width:100%;border-collapse:collapse;table-layout:fixed;border:1px solid #999;font:11px Arial,sans-serif;color:#222;background:#fff;margin:0 0 6px}.fu-legacy-statement col{width:16.6667%}.fu-legacy-statement td,.fu-legacy-statement th{border:0;border-bottom:1px solid #aaa;padding:2px 4px;line-height:1.25;text-align:left;vertical-align:middle;font-weight:400;overflow-wrap:anywhere;background:#fff}.fu-legacy-statement .fu-legacy-company{font-size:16px;font-weight:700;text-align:center;padding:3px}.fu-legacy-statement .fu-legacy-address{text-align:center;font-weight:600;font-size:11px}.fu-legacy-statement .fu-legacy-spacer{height:14px;padding:0}
        .fu-page .fu-statement-scroll{overflow-x:auto}.fu-page .fu-legacy-statement{min-width:650px}.fu-page .fu-ledger-table thead th{background:#9eb5c1;color:#fff}
      `}</style>
      <div className="container-fluid fu-container">
        <header className="fu-heading">
          <div><h1>{pageTitle}</h1><p className="fu-subtitle">Manage customer follow-ups, payment statements and discussion history.</p></div>
          <button type="button" className="btn btn-outline-primary btn-sm" onClick={refreshRows} disabled={saving || rowsLoading}>
            <i className="ri-refresh-line me-1" aria-hidden="true" />Refresh
          </button>
        </header>

        <section className="card fu-card" aria-label="Follow-up filters">
          <div className="card-body fu-filter-grid">
            <div><SearchableSelect id="fu-type" label="Type" options={statusOptions} value={type} onChange={setType} disabled={mastersLoading || saving} /></div>
            <div><SearchableSelect id="fu-project" label="Project" options={projectOptions} value={project} onChange={setProject} disabled={mastersLoading || saving} /></div>
            <div><div className="form-label">Follow-Up Period</div>
              <div className="fu-periods" role="group" aria-label="Follow-up date filter">
                {periods.map(value => <button key={value} type="button" className={`btn btn-sm ${period === value ? 'btn-primary' : 'btn-light'}`} aria-pressed={period === value} disabled={saving} onClick={() => setPeriod(value)}>{value}</button>)}
              </div>
            </div>
            {mastersLoading && <span className="small text-muted" role="status">Loading filters…</span>}
          </div>
        </section>

        {mastersError && <div className="alert alert-danger mb-0" role="alert">{mastersError}</div>}

        <div className="fu-stats" aria-label="Summary of displayed customers" aria-busy={rowsLoading}>
          {[
            ['Customers', filteredRows.length, 'ri-group-line', ''],
            ['Total Cost (₹)', money(totals.cost), 'ri-wallet-3-line', ''],
            ['Total Paid (₹)', money(totals.paid), 'ri-checkbox-circle-line', 'text-success'],
            ['Balance (₹)', money(totals.balance), 'ri-time-line', 'text-danger']
          ].map(([label, value, icon, color]) => (
            <div className="card fu-card fu-stat" key={label}>
              <div className="fu-stat-icon"><i className={icon} aria-hidden="true" /></div>
              <div style={{ minWidth: 0 }}><div className="fu-stat-label">{label}</div>{rowsLoading ? <span className="fu-stat-skeleton" aria-hidden="true" /> : <div className={`fu-stat-value ${color}`}>{rowsError ? '—' : value}</div>}</div>
            </div>
          ))}
        </div>

        <div className="fu-grid">
        <section className="card fu-card fu-list-panel" aria-busy={rowsLoading}>
          <div className="card-header">
            <div><h2 className="fu-title">Customer List</h2><div className="fu-subtitle mt-1">{period} · {rowsLoading ? 'Loading…' : `${filteredRows.length} of ${rows.length} customers`}</div></div>
            <div className="input-group input-group-sm fu-search">
              <span className="input-group-text"><i className="ri-search-line" aria-hidden="true" /></span>
              <input type="search" className="form-control" placeholder="Search name, plot, mobile or remark" aria-label="Search follow-up customers" value={search} onChange={event => setSearch(event.target.value)} />
              {search && <button type="button" className="btn btn-outline-secondary" aria-label="Clear search" onClick={() => setSearch('')}><i className="ri-close-line" aria-hidden="true" /></button>}
            </div>
          </div>
          <div className="fu-scroll fu-list-scroll" tabIndex={0} aria-label="Scrollable customer list">
            <table className="table table-hover fu-table fu-list-table">
              <thead><tr>{sortableHeader('Follow-Up Date', 'FOLLOW_DATE')}{sortableHeader('Customer Name', 'CUST_DTL')}{sortableHeader('Plot No.', 'PLOT_NO')}{sortableHeader('Remark', 'REMARK')}{sortableHeader('Total (₹)', 'TOTAL_COST', 'fu-money')}{sortableHeader('Paid (₹)', 'TOTAL_PAID', 'fu-money')}{sortableHeader('Balance (₹)', 'BALANCE', 'fu-money')}<th scope="col" className="text-center">Actions</th></tr></thead>
              <tbody>
                {rowsLoading ? <tr><td colSpan={8}><div className="fu-empty" role="status"><span className="spinner-border spinner-border-sm me-2" />Loading follow-ups…</div></td></tr>
                  : rowsError ? <tr><td colSpan={8}><div className="fu-empty" role="alert">{rowsError}<div className="mt-2"><button type="button" className="btn btn-outline-primary btn-sm" onClick={refreshRows} disabled={saving}>Retry</button></div></div></td></tr>
                  : filteredRows.length ? filteredRows.map((row, index) => {
                    const id = fmt(row.SRNO);
                    const cancelled = ['2', '3'].includes(fmt(row.PURCHASE_CODE));
                    const isSelected = Boolean(id && id === selectedSrno);
                    return <tr key={`${id}-${index}`} className={`${cancelled ? 'fu-cancelled ' : ''}${isSelected ? 'fu-selected' : ''}`}>
                      <td className="text-nowrap">{display(date(row.FOLLOW_DATE || row.TDATE))}</td>
                      <td className="fu-name-cell"><div className="fw-semibold">{display(row.CUST_DTL || row.CUST_DETAILS)}</div>{row.MOBILE_NO && <div className="fu-subtitle">{fmt(row.MOBILE_NO)}</div>}{isSelected && <small className="text-primary">Selected</small>}</td>
                      <td className="text-nowrap">{display(row.PLOT_NO)}</td><td className="fu-remark-cell">{display(row.REMARK)}</td>
                      <td className="fu-money">{money(row.TOTAL_COST)}</td><td className="fu-money text-success">{money(row.TOTAL_PAID)}</td><td className="fu-money fw-semibold">{money(row.BALANCE)}</td>
                      <td className="text-nowrap text-center"><div className="d-flex justify-content-center gap-1">
                        <button type="button" className="btn btn-soft-primary btn-sm d-inline-flex align-items-center justify-content-center" style={{ width: 32, height: 32 }} title="Show Customer Details" aria-label="Show Customer Details" disabled={saving || !id} onClick={() => openCustomer(row, 'statement')}><i className="ri-eye-line fs-16" aria-hidden="true" /></button>
                        <button type="button" className="btn btn-soft-success btn-sm d-inline-flex align-items-center justify-content-center" style={{ width: 32, height: 32 }} title="Add Follow-Up" aria-label="Add Follow-Up" disabled={saving || !id} onClick={() => openCustomer(row, 'followup')}><i className="ri-chat-3-line fs-16" aria-hidden="true" /></button>
                      </div></td>
                    </tr>;
                  }) : <tr><td colSpan={8}><div className="fu-empty"><i className="ri-inbox-line" aria-hidden="true" />{search ? 'No customers match your search.' : 'No follow-ups found for the selected filters.'}</div></td></tr>}
              </tbody>
              {!rowsLoading && !rowsError && filteredRows.length > 0 && <tfoot><tr><td colSpan={4}>Displayed Total</td><td className="fu-money">{money(totals.cost)}</td><td className="fu-money">{money(totals.paid)}</td><td className="fu-money">{money(totals.balance)}</td><td /></tr></tfoot>}
            </table>
          </div>
          <div className="fu-bottom"><span>Totals reflect the displayed customer list.</span><span><span className="text-danger">●</span> Highlighted purchase codes: 2 / 3</span></div>
        </section>

          <section className="card fu-card fu-statement-panel" ref={statementRef} aria-busy={detailsLoading}>
            <div className="card-header"><h2 className="fu-title">Customer Statement</h2><button type="button" className="btn btn-outline-primary btn-sm" onClick={printStatement} disabled={!selected || detailsLoading || Boolean(detailsError)}><i className="ri-printer-line me-1" aria-hidden="true" />Print</button></div>
            <div className="card-body">
              {printError && <div className="alert alert-danger" role="alert">{printError}</div>}
              {!selected ? <div className="fu-empty"><i className="ri-file-list-3-line" aria-hidden="true" />Select a customer from the list to view their statement.</div>
                : detailsLoading ? <div className="fu-empty" role="status"><span className="spinner-border spinner-border-sm me-2" />Loading statement…</div>
                : detailsError ? <div className="alert alert-danger mb-0" role="alert">{detailsError}<div className="mt-2"><button type="button" className="btn btn-outline-danger btn-sm" disabled={saving} onClick={() => loadCustomerDetails(selected, { preserveRemark: true })}>Retry</button></div></div>
                : <div id="fu-statement-document">
                  <div className="fu-statement-scroll">
                    <table className="fu-legacy-statement" aria-label="Customer and property details">
                      <colgroup>{Array.from({ length: 6 }, (_, index) => <col key={index} />)}</colgroup>
                      <tbody>
                        <tr><th colSpan={6} className="fu-legacy-company">{statementCompanyName}</th></tr>
                        <tr><td colSpan={6} className="fu-legacy-address">{statementCompanyAddress}</td></tr>
                        <tr aria-hidden="true"><td colSpan={6} className="fu-legacy-spacer" /></tr>
                        <tr><td colSpan={6}>Customer Name : <strong>{name}</strong></td></tr>
                        <tr><td colSpan={6}>Address : <strong>{fmt(customer.ADDR || customer.ADDRESS || selected.ADDR)}</strong></td></tr>
                        <tr aria-hidden="true"><td colSpan={6} className="fu-legacy-spacer" /></tr>
                        <tr><th scope="row">Contact No.</th><td colSpan={5}>{fmt(customer.MOBILE_NO || selected.MOBILE_NO)}</td></tr>
                        {statementRows.map((pairs, index) => <tr key={index}>{pairs.map(([label, value]) => <React.Fragment key={label}><th scope="row">{label}</th><td>{fmt(value)}</td></React.Fragment>)}</tr>)}
                        <tr><th scope="row">Remark</th><td colSpan={5}>{fmt(customer.REMARK)}</td></tr>
                      </tbody>
                    </table>
                  </div>
                  <div className="fu-scroll" tabIndex={0} aria-label="Scrollable payment transactions">
                    <table className="table table-bordered fu-table fu-ledger-table"><thead><tr><th scope="col">Sr. No.</th><th scope="col">Date</th><th scope="col">Particular</th><th scope="col">Receipt No.</th><th scope="col">Remark</th><th scope="col" className="fu-money">Debit</th><th scope="col" className="fu-money">Credit</th><th scope="col" className="fu-money">Balance</th></tr></thead>
                      <tbody>{details.transactions.length ? details.transactions.map((row, index) => <tr key={`${fmt(row.SRNO)}-${index}`}>
                        <td>{fmt(row.SRNOXT || index + 1)}</td><td className="text-nowrap">{display(date(row.SHOW_DATE || row.BOOKING_DATE))}</td><td>{display(row.REMARK)}</td>
                        <td>{row.RECEIPT_NO ? <button type="button" className="btn btn-link btn-sm p-0" disabled={!row.SRNO} onClick={() => setReceiptSrno(fmt(row.SRNO))}>{fmt(row.RECEIPT_NO)}</button> : '—'}</td>
                        <td>{display(row.NARRATION)}</td><td className="fu-money text-end">{money(row.DR)}</td><td className="fu-money text-end">{money(row.CR)}</td><td className="fu-money text-end">{money(row.BALANCE)}</td>
                      </tr>) : <tr><td colSpan={8} className="text-center text-muted py-3">No transactions found.</td></tr>}</tbody>
                      <tfoot><tr><td colSpan={5} className="text-end">Total (₹)</td><td className="fu-money text-end">{money(transactionTotals.debit)}</td><td className="fu-money text-end">{money(transactionTotals.credit)}</td><td /></tr></tfoot>
                    </table>
                  </div>
                </div>}
            </div>
          </section>

          <section className="card fu-card fu-form-panel" id="fu-followup-panel" ref={followupRef}>
            <div className="card-header"><h2 className="fu-title">Customer Follow-Up</h2><i className="ri-chat-3-line text-muted" aria-hidden="true" /></div>
            <div className="card-body">
              {!selected ? <div className="fu-empty"><i className="ri-user-follow-line" aria-hidden="true" />Select a customer to manage follow-ups.</div> : <>
                <div className="fu-customer-box"><h3>{name}</h3><div className="row g-2 small">
                  <div className="col-6"><small>Contact No.</small>{display(customer.MOBILE_NO || selected.MOBILE_NO)}</div>
                  <div className="col-6"><small>Plot No.</small>{display(customer.PLOT_NO || selected.PLOT_NO)}</div>
                  <div className="col-12"><small>Optional Contact No.</small>{display(customer.OPTION_CONTACT_NO || selected.OPTION_CONTACT_NO)}</div>
                </div></div>
                {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}
                
                {permission.canEdit ? <form onSubmit={submitFollowUp}>
                  <div className="mb-3"><label className="form-label" htmlFor="fu-remark">Remark <span className="text-danger">*</span></label>
                    <textarea ref={remarkRef} id="fu-remark" className="form-control" rows={3} maxLength={1000} placeholder="Enter discussion or follow-up notes…" value={remark} onChange={event => setRemark(event.target.value)} disabled={saving} required />
                    <div className="text-end fu-subtitle mt-1">{remark.length}/1000</div>
                  </div>
                  <div className="mb-3"><label className="form-label" htmlFor="fu-date-text">Next Follow-Up Date <span className="text-danger">*</span></label>
                    <div className="input-group"><input id="fu-date-text" type="text" inputMode="numeric" placeholder="DD/MM/YYYY" maxLength={10} className={`form-control${followDateText.length === 10 && !validIsoDate(followDate) ? ' is-invalid' : ''}`} value={followDateText} onChange={event => { const value = event.target.value; setFollowDateText(value); setFollowDate(/^\d{2}\/\d{2}\/\d{4}$/.test(value) ? iso(value) : ''); }} onBlur={() => { if (validIsoDate(followDate)) setFollowDateText(date(followDate)); }} disabled={saving} required />
                      <span className="input-group-text fu-calendar" title="Open calendar"><i className="ri-calendar-line" aria-hidden="true" /><input type="date" aria-label="Calendar for Follow-Up Date" value={followDate} onClick={event => { try { event.currentTarget.showPicker?.(); } catch {} }} onChange={event => { setFollowDate(event.target.value); setFollowDateText(date(event.target.value)); }} disabled={saving} /></span>
                    </div><div className="fu-subtitle mt-1">DD/MM/YYYY</div>
                  </div>
                  <button type="submit" className="btn btn-primary w-100" disabled={saving || detailsLoading || Boolean(detailsError)}>{saving ? <><span className="spinner-border spinner-border-sm me-2" />Submitting…</> : <><i className="ri-save-line me-1" aria-hidden="true" />Save Follow-Up</>}</button>
                </form> : <div className="alert alert-info py-2 mb-0">View only: You do not have permission to add follow-ups.</div>}
              </>}
              <div className="fu-history-panel mt-3 pt-3 border-top" aria-busy={detailsLoading}>
                <div className="d-flex align-items-center justify-content-between gap-2 mb-2"><h3 className="fu-title">Follow-Up History ({detailsLoading || detailsError ? '—' : details.history.length})</h3></div>
                {!selected ? <div className="fu-empty">Select a customer to load history.</div> : detailsLoading ? <div className="fu-empty" role="status"><span className="spinner-border spinner-border-sm me-2" />Loading history…</div> : detailsError ? <div className="text-muted small">History could not be loaded. Retry from the statement panel.</div> : details.history.length ? <div className="fu-history-scroll" tabIndex={0} aria-label="Scrollable follow-up history">{details.history.map((item, index) => <article key={`${fmt(item.TDATE)}-${index}`} className="fu-history-item"><div className="fu-subtitle"><i className="ri-calendar-event-line me-1" aria-hidden="true" />{display(date(item.TDATE))}</div><p title={fmt(item.REMARK)}>{display(item.REMARK)}</p></article>)}</div> : <div className="fu-empty">No follow-up history found.</div>}
              </div>
            </div>
          </section>
        </div>
      </div>
      <PaymentReceiptModal open={Boolean(receiptSrno)} cpCode={cp} srno={receiptSrno} statement={customer} plot={selected || {}} logoUrl={companySelection?.selected?.LOGO || companySelection?.selected?.logo || ''} companyName={statementCompanyName} companyAddress={statementCompanyAddress} onClose={() => setReceiptSrno('')} />
    </div>
  );
}
