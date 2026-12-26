import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useToastState } from '../utils/toastState.js';
import { getPagePermission } from '../services/pagePermission.js';
import {
  getTransactionPageData, getTransactionDetails, saveTransaction,
  deleteTransaction, sendTransactionSms,
} from '../services/sacchidanandApi.js';
import PaymentReceiptModal from '../components/PaymentReceiptModal.jsx';
import { showLoadingToast, showToast } from '../components/ToastNotifications.jsx';
import { confirmAction, showLoadingAlert } from '../utils/confirmation.js';

export const menuId = 12;

const text = value => value == null ? '' : String(value);
const normalize = row => Object.fromEntries(Object.entries(row || {}).map(([k, v]) => [k.toUpperCase(), v]));
const unwrap = result => result?.data ?? result;
const list = value => Array.isArray(value) ? value.map(normalize) : [];
const number = value => Number(text(value).replace(/,/g, ''));
const numeric = value => Number.isFinite(number(value)) ? number(value) : 0;
const money = value => numeric(value).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const idValid = value => /^\d+$/.test(text(value)) && /[1-9]/.test(text(value));
// Debit entries are protected from editing and deletion on this page.
const isDebit = row => numeric(row?.DR) > 0;
const purchaseStatuses = {
  '1': { label: 'Agreement', tone: 'positive' },
  '2': { label: 'Cancelled(Customer)', tone: 'cancelled' },
  '3': { label: 'Cancelled(Own)', tone: 'cancelled' },
  '4': { label: 'Registered', tone: 'positive' },
  '5': { label: 'Token', tone: 'token' },
  '6': { label: 'RL', tone: 'rl' },
};
const statusKey = value => text(value).toLowerCase().replace(/[^a-z0-9]/g, '');
function purchaseStatus(plot, purchaseCode) {
  const raw = text(plot?.SALE_TYPE).trim();
  const key = statusKey(raw);
  return (key && (purchaseStatuses[key] || Object.values(purchaseStatuses).find(item => statusKey(item.label) === key)))
    || purchaseStatuses[text(plot?.PURCHASE_CODE).trim()]
    || purchaseStatuses[text(purchaseCode).trim()]
    || { label: raw || 'EMI Summary', tone: 'neutral' };
}
function ActionIcon({ kind }) {
  return <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    {kind === 'edit' ? <><path d="m16 3 5 5M4 20l5-1 12-12a2 2 0 0 0-5-5L4 14l-1 7Z"/><path d="M13 21h8"/></> : <><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/></>}
  </svg>;
}
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
// Validate real calendar dates without relying on browser locale or Date.parse.
function validIso(year, month, day) {
  const y = Number(year), m = Number(month), d = Number(day);
  if (y < 1 || y > 9999 || m < 1 || m > 12 || d < 1) return '';
  const leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (d > days[m - 1]) return '';
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
function iso(value) {
  const s = text(value).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:T|\s|$)/);
  if (m) return validIso(m[1], m[2], m[3]);
  m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:\s|$)/);
  if (m) return validIso(m[3], m[2], m[1]);
  m = s.match(/^\/?Date\((-?\d+)(?:[+-]\d{4})?\)\/?$/);
  if (m) {
    const d = new Date(Number(m[1]));
    return Number.isFinite(d.getTime()) ? validIso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()) : '';
  }
  return '';
}
const displayDate = value => {
  const s = iso(value);
  return s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : text(value);
};
const dateInputValue = value => iso(value) ? displayDate(value) : '';
const validDateInput = value => /^\d{2}\/\d{2}\/\d{4}$/.test(value) && Boolean(iso(value));
function maskDate(value) {
  const digits = text(value).replace(/\D/g, '').slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join('/');
}
const transactionTypes = customer => customer ? ['EMI', 'Down Payment', 'Token'] : ['Advance', 'Penalty'];
const paymentMethods = ['Bank', 'Bank of Maharashtra', 'Cheque', 'PhonePe', 'Google Pay', 'Paytm', 'Smart Hub', 'RTGS', 'HDFC Bank', 'Card', 'Online', 'Cash'];
const freshForm = type => ({ SRNO: '0', TRANSACTION_TYPE: type === 'Customer' ? '' : 'Advance', TRAN_DATE: displayDate(today()), CHEQUE_DATE: displayDate(today()), PAY_BY: 'Bank', CHQ_BANK: '', UTR_NO: '', RECEIPT_NO: '', PAY_AMOUNT: '', REMARK: '' });
const emptyDetails = () => ({ plot: [], emi: [], transactions: [], statementDetails: {}, statementLogoUrl: '' });
const amountOf = row => text(row.AMT ?? row.PAY_AMOUNT ?? (numeric(row.CR) !== 0 ? row.CR : row.DR)).replace(/,/g, '');

// Local Indian number-to-words conversion: no extra API dependency.
function amountWords(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0 || n >= 1e12) return '';
  const ones = ['Zero','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen'];
  const tens = ['', '', 'Twenty','Thirty','Forty','Fifty','Sixty','Seventy','Eighty','Ninety'];
  const words = x => {
    if (x < 20) return ones[x];
    if (x < 100) return tens[Math.floor(x / 10)] + (x % 10 ? ` ${words(x % 10)}` : '');
    for (const [unit, label] of [[10000000, 'Crore'], [100000, 'Lakh'], [1000, 'Thousand'], [100, 'Hundred']]) {
      if (x >= unit) return `${words(Math.floor(x / unit))} ${label}${x % unit ? ` ${words(x % unit)}` : ''}`;
    }
    return '';
  };
  const totalPaise = Math.round(n * 100);
  const rupees = Math.floor(totalPaise / 100), paise = totalPaise % 100;
  return `${words(rupees)} Rupees${paise ? ` and ${words(paise)} Paise` : ''} Only`;
}

// Legacy CUST_DETAILS commonly ends in [plot / project] [mobile].
// Preserve the original label for search/confirmation and the original IDs for API calls.
function partyDisplay(row, label, customer) {
  let name = text(label).trim();
  let mobile = text(row.MOBILE_NO || row.MOBILE || row.CONTACT_NO).trim();
  let plotLabel = '';
  const phone = name.match(/\s*\[([+\d][\d\s-]{7,17})\]\s*$/);
  if (phone && phone[1].replace(/\D/g, '').length >= 10) {
    mobile = mobile || phone[1].trim();
    name = name.slice(0, phone.index).trim();
  }
  if (customer) {
    const plot = name.match(/\s*\[([^\[\]]+)\]\s*$/);
    if (plot) {
      plotLabel = plot[1].trim();
      name = name.slice(0, plot.index).trim();
    }
    plotLabel = plotLabel || text(row.PLOT_NO).trim();
  }
  return { name: name || label, mobile, plotLabel };
}

// Page-local searchable selector: shared SearchableSelect is not changed.
function PartySelect({ type, options, value, disabled, onChange }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const root = useRef(null), trigger = useRef(null), search = useRef(null), results = useRef(null);
  const selected = options.find(option => option.value === value);
  const placeholder = options.length ? `Select ${type}` : `No ${type.toLowerCase()}s found`;
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const filtered = options.filter(option => {
    const haystack = `${option.label} ${option.name} ${option.mobile} ${option.plotLabel} ${option.custCode}`.toLowerCase();
    return words.every(word => haystack.includes(word));
  });
  function close(restoreFocus = false) {
    setOpen(false); setQuery('');
    if (restoreFocus) trigger.current?.focus();
  }
  useEffect(() => {
    if (!open) return;
    search.current?.focus();
    const outside = e => { if (!root.current?.contains(e.target)) { setOpen(false); setQuery(''); } };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);
  useEffect(() => { if (disabled) { setOpen(false); setQuery(''); } }, [disabled]);
  function choose(key) { if (!disabled) { close(true); onChange(key); } }
  function handleKey(e) {
    if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); close(true); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!open) { e.preventDefault(); if (!disabled) setOpen(true); return; }
      const buttons = Array.from(results.current?.querySelectorAll('button') || []);
      if (!buttons.length) return;
      const index = buttons.indexOf(document.activeElement);
      const next = e.key === 'ArrowDown' ? (index + 1) % buttons.length : (index <= 0 ? buttons.length - 1 : index - 1);
      e.preventDefault(); buttons[next]?.focus();
    }
  }
  return <div ref={root} className="tx-party-select" onKeyDown={handleKey} onBlur={e => {
    if (!e.currentTarget.contains(e.relatedTarget)) close();
  }}>
    <label className="form-label" htmlFor="tx-party">Select {type} <span className="text-danger">*</span></label>
    <button ref={trigger} id="tx-party" type="button" className="tx-party-trigger" disabled={disabled || !options.length}
      aria-expanded={open} aria-controls="tx-party-popup" title={selected?.name || placeholder}
      onClick={() => { if (open) close(); else setOpen(true); }}>
      <span className={`tx-party-name${selected ? '' : ' text-muted'}`}>{selected ? selected.name : placeholder}{selected?.cancelled ? ' ❌' : ''}</span>
      <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m4 6 4 4 4-4" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button>
    {open && <div id="tx-party-popup" className="tx-party-popup" role="group" aria-label={`Choose ${type}`}>
      <div className="tx-party-search"><input ref={search} type="search" className="form-control form-control-sm" value={query}
        aria-label={`Search ${type}`} placeholder={type === 'Customer' ? 'Search name, mobile or plot no...' : 'Search name or mobile...'}
        onChange={e => setQuery(e.target.value)} /></div>
      <div ref={results} className="tx-party-results">
        {value && <button type="button" className="tx-party-option text-muted" onClick={() => choose('')}>Clear selection</button>}
        {filtered.map(option => <button key={option.value} type="button" className={`tx-party-option${option.value === value ? ' is-selected' : ''}`}
          aria-pressed={option.value === value} onClick={() => choose(option.value)}>
          <span className="tx-option-heading"><span>{option.name}{option.cancelled ? ' ❌' : ''}</span>{option.value === value && <span aria-hidden="true">✓</span>}</span>
          {(option.mobile || option.plotLabel) && <span className="tx-option-meta"><span>{option.mobile}</span>{option.plotLabel && <span>Plot: {option.plotLabel}</span>}</span>}
        </button>)}
        {!filtered.length && <div className="text-muted p-2" role="status">No matching results.</div>}
      </div>
    </div>}
  </div>;
}

function Field({ label, name, half = false, required, children }) {
  return <div className={half ? 'col-6' : 'col-12'}>
    <label className="form-label" htmlFor={`tx-${name}`}>{label}{required && <span className="text-danger"> *</span>}</label>
    {children}
  </div>;
}

// The visible input is always dd/MM/yyyy; the native calendar is only a picker.
function DateInput({ name, value, onChange }) {
  const picker = useRef(null);
  const field = useRef(null);
  const openCalendar = () => {
    try {
      if (typeof picker.current?.showPicker === 'function') {
        picker.current.showPicker();
        return;
      }
    } catch { /* Manual entry remains available when the browser blocks showPicker. */ }
    field.current?.focus();
  };
  return <div className="tx-date-input input-group input-group-sm">
    <input ref={field} id={`tx-${name}`} name={name} type="text"
      className="form-control form-control-sm" inputMode="numeric" autoComplete="off"
      placeholder="dd/mm/yyyy" maxLength={10} required value={value}
      aria-label={`${name === 'TRAN_DATE' ? 'Transaction Date' : 'Pay By Date'} (dd/mm/yyyy)`}
      onChange={e => onChange(maskDate(e.target.value))}
      onPaste={e => {
        const pasted = e.clipboardData.getData('text').trim();
        if (iso(pasted)) { e.preventDefault(); onChange(displayDate(pasted)); }
      }} />
    <button type="button" className="btn btn-outline-secondary tx-calendar-btn" onClick={openCalendar}
      title="Select date" aria-label={`Open ${name === 'TRAN_DATE' ? 'transaction' : 'payment'} date calendar`}>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 10h18"/></svg>
    </button>
    <input ref={picker} type="date" className="tx-native-picker" tabIndex={-1} aria-hidden="true"
      value={iso(value)} onChange={e => onChange(dateInputValue(e.target.value))} />
  </div>;
}

function Modal({ title, children, footer, onClose, large = false }) {
  const closeRef = useRef(null);
  useEffect(() => {
    const previous = document.activeElement;
    closeRef.current?.focus();
    const onKey = e => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); previous?.focus(); };
  }, [onClose]);
  return <>
    <div className="modal-backdrop show" />
    <div className="modal show d-block" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
      <div className={`modal-dialog modal-dialog-centered modal-dialog-scrollable ${large ? 'modal-xl' : 'modal-lg'}`}>
        <div className="modal-content">
          <div className="modal-header"><h5 className="modal-title">{title}</h5><button ref={closeRef} type="button" className="btn-close" aria-label="Close" onClick={onClose} /></div>
          <div className="modal-body">{children}</div>
          <div className="modal-footer">{footer}<button type="button" className="btn btn-secondary" onClick={onClose}>Close</button></div>
        </div>
      </div>
    </div>
  </>;
}

async function writeLedgerClipboard({ html, plain }) {
  if (navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
    try {
      await navigator.clipboard.write([new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([plain], { type: 'text/plain' }),
      })]);
      return 'rich';
    } catch { /* Try the legacy copy event if clipboard permission is unavailable. */ }
  }
  let handled = false;
  const onCopy = event => {
    if (!event.clipboardData) return;
    event.clipboardData.setData('text/html', html);
    event.clipboardData.setData('text/plain', plain);
    event.preventDefault();
    handled = true;
  };
  document.addEventListener('copy', onCopy);
  try {
    if (document.execCommand?.('copy') && handled) return 'rich';
  } catch { /* Plain text is the final fallback. */ }
  finally { document.removeEventListener('copy', onCopy); }
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(plain);
    return 'plain';
  }
  throw new Error('Clipboard unavailable. Allow clipboard access and try again.');
}

// The export follows the supplied legacy portrait statement (two tables).
const htmlEscape = value => text(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const firstText = (...values) => values.map(v => text(v).trim()).find(Boolean) || '';
function statementModel({ rows, emi, plot, party, type, companyName, companyAddress, statementDetails }) {
  const customer = type === 'Customer';
  const sources = [normalize(statementDetails), normalize(plot), normalize(party?.source), normalize(emi?.[0])];
  const get = (...keys) => firstText(...sources.flatMap(row => keys.map(key => row[key])));
  const status = customer ? purchaseStatus({ ...plot, ...normalize(statementDetails) }, party?.purchaseCode) : { label: type, tone: 'neutral' };
  const headers = ['Sr.No.', 'Date', customer ? 'Particular' : 'Transaction Type', ...(customer ? ['Rec.No.'] : []), 'Remark', 'Debit', 'Credit', 'Balance'];
  const entries = rows.map((row, i) => [text(row.SRNOXT ?? i + 1), displayDate(row.SHOW_DATE || row.BOOKING_DATE || row.TDATE),
    text(customer ? row.REMARK ?? row.TRANS_TYPE : row.TTYPE ?? row.TRANS_TYPE), ...(customer ? [text(row.RECEIPT_NO)] : []),
    text(customer ? row.NARRATION : row.REMARK), numeric(row.DR), numeric(row.CR), numeric(row.BALANCE)]);
  const totals = rows.reduce((a, r) => [a[0] + numeric(r.DR), a[1] + numeric(r.CR)], [0, 0]).map(v => Math.round(v * 100) / 100);
  const company = firstText(get('FULL_NAME'), companyName, get('COMPANY_NAME','COMPANY_DTL'));
  const address = firstText(companyAddress, get('COMPANY_ADDRESS','CP_ADDRESS','CPADDR'));
  const project = get('PROJECT_NAME','PROJECT_DTL','PROJECT');
  const area = get('AREA_SQ_FT','AREA_SQFT','AREA');
  const rate = get('SALE_RATE','RATE');
  const projectStatus = status.label === 'EMI Summary' ? '' : status.label.toUpperCase();
  const projectText = projectStatus && !project.toUpperCase().includes(`(${projectStatus})`) ? [project, `(${projectStatus})`].filter(Boolean).join('\n') : project;
  const executive = get('EXECUTIVE_DTL','EXECTIVE_DTL','EXECUTIVE','EXECTIVE','MEMB_DETAILS','MEMB_NAME','EXECUTIVE_NAME','EXECTIVE_NAME');
  const executiveCode = get('MEMB_CODE','EXECUTIVE_CODE','EXECTIVE_CODE');
  const emiAmount = get('EMI_AMOUNT','EMI_AMT');
  const fields = {
    name: firstText(normalize(statementDetails).CUST_DETAILS, get('CUSTOMER_NAME','CUST_NAME'), party?.name),
    address: get('CUSTOMER_ADDRESS','CUST_ADDRESS','ADDRESS','ADDR','ADDRESS1'),
    mobile: firstText(get('CONTACT_NO','MOBILE_NO','MOBILE'), party?.mobile),
    project: projectText,
    plot: firstText(get('PLOT_NO'), party?.plotLabel),
    areaRate: firstText(get('RATE_AREA_SQ_FT','AREA_RATE','AREA_X_RATE'), area && rate ? `${area}*${rate}` : ''),
    mauja: get('MAUJA','MOUZA'), phn: get('PHN','P_H_N'), khasara: get('KHASARA','KHASRA'),
    taluka: get('TALUKA'), district: get('DISTRICT'), agreementDate: displayDate(get('AGREEMENT_DATE','AGR_DATE')),
    executive: executive && executiveCode && !executive.includes(executiveCode) ? `${executive}\n[${executiveCode}]` : executive.replace(/\s*(\[[^\]]+\])\s*$/, '\n$1'),
    emiAmount: emiAmount ? (emiAmount.endsWith('/-') ? emiAmount : `${emiAmount}/-`) : '',
    lastDate: displayDate(get('LAST_DATE','EMI_LAST_DATE','LAST_EMI_DATE','EMI_END_DATE')),
    remark: get('CUSTOMER_REMARK','CUST_REMARK','AGREEMENT_REMARK','REMARK'),
  };
  // Each row in the top table has six equal-width cells unless explicitly merged.
  const c = (value, opts = {}) => ({ value, span: 1, ...opts });
  const full = (value, opts = {}) => [c(value, { span: 6, ...opts })];
  const pair = (label, value, opts = {}) => [c(label), c(value, { bold: true, small: true, ...opts })];
  const info = [full(company, { bold: true, center: true, size: 20 }), full(address, { bold: true, center: true }), full('', { blank: true }),
    full(fields.name, { prefix: `${type} Name : `, bold: true, size: 14 }), full(fields.address, { prefix: 'Address : ', bold: true, small: true }), full('', { blank: true }),
    [...pair('Contact No.', fields.mobile), c(''), c(''), c(''), c('')],
    ...(customer ? [
      [...pair('Project', fields.project), ...pair('Plot No.', fields.plot), ...pair('Area * Rate', fields.areaRate)],
      [...pair('Mauja', fields.mauja), ...pair('P.H.N.', fields.phn), ...pair('Khasara', fields.khasara)],
      [...pair('Taluka', fields.taluka), ...pair('District', fields.district), ...pair('Agr.Date', fields.agreementDate)],
      [...pair('Executive', fields.executive, { color: '0000FF' }), ...pair('EMI Amount', fields.emiAmount), ...pair('Last Date', fields.lastDate)],
      [c('Remark'), c(fields.remark, { span: 5, color: 'FF0000' })],
    ] : [])];
  return { company, type, customer, status, headers, entries, totals, info,
    filename: `Transaction_Statement_${text(party?.value || 'Report').replace(/[^a-zA-Z0-9_-]/g, '_')}_${today()}` };
}
function statementLogoSource(explicit) {
  if (explicit) return explicit;
  // Reuse the logo already rendered by the application, without guessing an asset path.
  const image = document.querySelector('.navbar-brand-box .logo-lg img, .navbar-header .logo-lg img, .app-menu .logo-lg img, .navbar-brand-box .logo img, header img[alt*="Sacchidanand" i], img[alt*="Sacchidanand" i]');
  return image?.currentSrc || image?.src || '';
}
async function makeStatementLogo(url) {
  if (!url) return null;
  try {
    const image = await new Promise((resolve, reject) => {
      const img = new Image(); img.crossOrigin = 'anonymous';
      const timer = setTimeout(() => reject(new Error('Logo load timed out')), 3500);
      img.onload = () => { clearTimeout(timer); resolve(img); };
      img.onerror = () => { clearTimeout(timer); reject(new Error('Logo unavailable')); };
      img.src = url;
    });
    if (!image.naturalWidth || !image.naturalHeight) return null;
    const canvas = document.createElement('canvas');
    canvas.width = 1000; canvas.height = 350;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.globalAlpha = .10;
    const scale = Math.min(940 / image.naturalWidth, 310 / image.naturalHeight);
    const width = image.naturalWidth * scale, height = image.naturalHeight * scale;
    ctx.drawImage(image, (1000 - width) / 2, (350 - height) / 2, width, height);
    return { data: canvas.toDataURL('image/png'), actual: true };
  } catch { return null; }
}
function statementHtml(report, logo, print = false) {
  const tableStyle = 'width:100%;border:3px solid #999;border-collapse:separate;border-spacing:2px;table-layout:fixed;font-family:Times New Roman,serif;font-size:14px;line-height:1.05;color:#000;';
  const td = (value, opts = {}) => {
    const tag = opts.header ? 'th' : 'td';
    const valueHtml = htmlEscape(value).replace(/\r?\n/g, '<br>');
    const prefix = opts.prefix ? `<span style="font-size:14px;font-weight:normal;">${htmlEscape(opts.prefix)}</span>` : '';
    const body = `${prefix}${opts.bold ? `<b>${valueHtml}</b>` : valueHtml}`;
    return `<${tag}${opts.span > 1 ? ` colspan="${opts.span}"` : ''} style="border:1px inset #a0a0a0;padding:0 1px;vertical-align:middle;text-align:${opts.center ? 'center' : opts.align || 'left'};font-size:${opts.size || (opts.small ? 12 : 14)}px;${opts.blank ? 'height:18px;' : ''}${opts.header ? 'font-weight:bold;background-color:#a1b9c6;' : ''}${opts.color ? `color:#${opts.color};` : ''}overflow-wrap:break-word;">${body || '&nbsp;'}</${tag}>`;
  };
  const tr = cells => `<tr>${cells.join('')}</tr>`;
  const table = (widths, content) => `<table border="1" cellspacing="2" cellpadding="0" style="${tableStyle}"><colgroup>${widths.map(w => `<col style="width:${w}%">`).join('')}</colgroup>${content}</table>`;
  const meta = table(Array(6).fill(100 / 6), `<tbody>${report.info.map(row => tr(row.map(cell => td(cell.value, cell)))).join('')}</tbody>`);
  const widths = report.customer ? [6.2,10,23,8.2,28.8,8.3,7,8.5] : [6,12,29,29,8,7,9];
  const footer = tr([td('Total:', { span: report.headers.length - 3, align: 'right', color: 'FF0000' }), ...report.totals.map(v => td(v, { color: 'FF0000' })), td('')]);
  const ledger = table(widths, `<thead>${tr(report.headers.map(h => td(h, { header: true, center: true })))}</thead><tbody>${report.entries.map(row => tr(row.map(v => td(v)))).join('')}</tbody><tfoot>${footer}</tfoot>`);
  const background = logo?.data && !print ? `background-image:url('${logo.data}');background-position:center;background-repeat:no-repeat;background-size:65% auto;` : '';
  const companyWatermark = statementCompanyWatermark(report.company, print);
  return `<div style="position:relative;font-family:Times New Roman,serif;color:#000;${background}">${print && logo?.data ? `<img class="statement-watermark" src="${htmlEscape(logo.data)}" alt="">` : ''}${companyWatermark}<div class="statement-content" style="position:relative;z-index:1;">${meta}<div style="height:10px;line-height:0;"></div>${ledger}</div></div>`;
}
function statementRows(report) {
  const n = report.headers.length;
  return [...report.info.map(row => row.flatMap(cell => [text(cell.prefix) + text(cell.value), ...Array(cell.span - 1).fill('')])), [], report.headers, ...report.entries,
    [...Array(n - 4).fill(''), 'Total:', ...report.totals, '']];
}
export function statementCompanyWatermark(company, print = false) {
  if (!company) return '';
  return `<div class="statement-company-watermarks" aria-hidden="true" style="position:${print ? 'fixed' : 'absolute'};inset:0;z-index:0;display:flex;flex-direction:column;justify-content:space-around;align-items:center;overflow:hidden;pointer-events:none;color:#64748b;font-family:Arial,sans-serif;font-size:26px;font-weight:bold;letter-spacing:2px;opacity:.14;">${Array.from({ length: 3 }, () => `<span style="display:block;max-width:100%;overflow:hidden;white-space:nowrap;transform:rotate(-30deg);">${htmlEscape(company)}</span>`).join('')}</div>`;
}
// Spreadsheet formula injection protection for textual fields. Numeric amounts remain numeric.
const safeExportText = value => typeof value === 'number' ? value : (/^[\s\u0000-\u001f]*[=+\-@]/.test(text(value)) ? "'" + text(value) : text(value));
function statementCsv(report) {
  return '\uFEFF' + statementRows(report).map(row => row.map(value => `"${text(safeExportText(value)).replace(/"/g, '""')}"`).join(',')).join('\r\n');
}
function downloadStatement(data, filename, mime) {
  const url = URL.createObjectURL(new Blob([data], { type: mime }));
  const link = document.createElement('a'); link.href = url; link.download = filename;
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
async function exportStatementExcel(report, logo) {
  const imported = await import('exceljs');
  const ExcelJS = imported.default || imported;
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Transaction Statement', { views: [{ showGridLines: false }], pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: .3, right: .3, top: .3, bottom: .3, header: .1, footer: .1 } } });
  // A common grid allows six equal info cells and the PDF's unequal ledger columns.
  const infoStops = [0,10,20,30,40,50,60];
  const ledgerStops = report.customer ? [0,3.72,9.72,23.52,28.44,45.72,50.7,54.9,60] : [0,4,11,28,46,51,55,60];
  const stops = [...new Set([...infoStops, ...ledgerStops])].sort((a,b) => a-b);
  sheet.columns = stops.slice(1).map((v,i) => ({ width: (v-stops[i]) * 1.6 }));
  const n = stops.length - 1;
  const edge = { style: 'thin', color: { argb: 'FF777777' } };
  const outside = { style: 'medium', color: { argb: 'FF999999' } };
  const font = opts => ({ name: 'Times New Roman', size: opts.size ? opts.size * .75 : opts.small ? 9 : 10.5, bold: Boolean(opts.bold || opts.header), color: { argb: 'FF' + (opts.color || '000000') } });
  function add(cells, bounds, { top = false, bottom = false } = {}) {
    const row = sheet.addRow([]); let pos = 0, height = 14;
    for (const opts of cells) {
      const start = stops.indexOf(bounds[pos]) + 1;
      pos += opts.span || 1;
      const end = stops.indexOf(bounds[pos]);
      if (end > start) sheet.mergeCells(row.number, start, row.number, end);
      const cell = row.getCell(start);
      cell.value = opts.prefix ? `${opts.prefix}${text(opts.value)}` : opts.value;
      if (opts.prefix && opts.bold) cell.value = { richText: [{ font: { name: 'Times New Roman', size: 11 }, text: opts.prefix }, { font: font(opts), text: text(opts.value) }] };
      cell.font = font(opts);
      cell.alignment = { vertical: 'middle', horizontal: opts.center ? 'center' : opts.align || 'left', wrapText: true };
      if (opts.header) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFA1B9C6' } };
      if (typeof opts.value === 'number') cell.numFmt = '0.########';
      for (let col = start; col <= end; col++) {
        row.getCell(col).border = { top: top ? outside : edge, bottom: bottom ? outside : edge, ...(col === start ? { left: start === 1 ? outside : edge } : {}), ...(col === end ? { right: end === n ? outside : edge } : {}) };
      }
      const width = (bounds[pos] - bounds[pos - (opts.span || 1)]) * 1.6;
      const lines = (text(opts.prefix) + text(opts.value)).split('\n').reduce((sum,line) => sum + Math.max(1, Math.ceil(line.length / Math.max(5,width-1))),0);
      height = Math.max(height, lines * (opts.size ? opts.size * .8 : opts.small ? 10 : 11) + 2);
    }
    row.height = Math.min(409, height);
    return row;
  }
  report.info.forEach((row,i) => add(row,infoStops,{top:i===0,bottom:i===report.info.length-1}));
  sheet.addRow([]).height = 8;
  const header = add(report.headers.map(value => ({value,header:true,center:true})),ledgerStops,{top:true});
  report.entries.forEach(row => add(row.map(value => ({value})),ledgerStops));
  add([{value:'Total:',span:report.headers.length-3,align:'right',color:'FF0000'}, ...report.totals.map(value => ({value,color:'FF0000'})),{value:''}],ledgerStops,{bottom:true});
  if (logo?.data && report.entries.length) {
    const imageId = workbook.addImage({ base64: logo.data, extension: 'png' });
    const imageWidth = 430, imageHeight = imageWidth * 350 / 1000;
    // A faint transparent image overlays the center of the populated statement.
    const centerRow = (header.number + sheet.rowCount) / 2;
    sheet.addImage(imageId, { tl: { col: n * .2, row: Math.max(1,centerRow-2) }, ext: { width: imageWidth, height: imageHeight }, editAs:'oneCell' });
  }
  const buffer = await workbook.xlsx.writeBuffer();
  downloadStatement(buffer, `${report.filename}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}
function printStatement(report, logo) {
  const popup = window.open('', '_blank');
  if (!popup) throw new Error('Allow pop-ups to print the statement.');
  popup.opener = null;
  popup.document.open();
  popup.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Transaction Statement</title><style>@page{size:A4 portrait;margin:8mm}body{margin:0;font-family:"Times New Roman",serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}.statement-watermark{position:fixed;top:38%;left:50%;transform:translate(-50%,-50%);width:65%;height:auto;z-index:0;pointer-events:none}.statement-content{position:relative;z-index:1}thead{display:table-header-group}tfoot{display:table-row-group}tr{break-inside:avoid}table{margin:0} @media screen{body{max-width:740px;margin:20px auto;padding:10px}}</style></head><body>${statementHtml(report, logo, true)}</body></html>`);
  popup.document.close();
  const images = [...popup.document.images];
  const ready = images.map(img => img.complete ? Promise.resolve() : new Promise(resolve => { img.onload = resolve; img.onerror = resolve; }));
  Promise.all(ready).then(() => { if (!popup.closed) { popup.focus(); popup.print(); } });
}
function ExportIcon({ kind }) {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{kind === 'copy' ? <><rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h2"/></> : kind === 'excel' ? <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z M14 2v6h6 M8 11l7 7m0-7-7 7"/></> : kind === 'csv' ? <><path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/></> : <><path d="M6 9V3h12v6M6 18H3V9h18v9h-3M6 14h12v7H6zM17 11h1"/></>}</svg>;
}
function StatementTools({ rows, emi, plot, party, type, companyName, companyAddress, statementDetails, statementLogoUrl, logoUrl, disabled }) {
  const [status, setStatus] = useState('');
  const [failed, setFailed] = useState(false);
  const [working, setWorking] = useState('');
  const [logo, setLogo] = useState(null);
  const operation = useRef(false), request = useRef(0);
  const logoSource = firstText(logoUrl, statementLogoUrl, statementDetails?.LOGO);
  const missingStatement = type === 'Customer' && !disabled && !Object.keys(statementDetails || {}).length;
  useEffect(() => { let active = true; setLogo(null); const source = statementLogoSource(logoSource); makeStatementLogo(source).then(result => { if (active) setLogo(result ? { ...result, source: logoSource } : null); }); return () => { active = false; }; }, [logoSource]);
  const currentLogo = logo?.source === logoSource ? logo : null;
  useEffect(() => { request.current++; setStatus(''); setFailed(false); return () => { request.current++; }; }, [rows]);
  async function run(kind) {
    if (disabled || missingStatement || operation.current) return;
    const token = ++request.current;
    operation.current = true; setWorking(kind); setStatus(''); setFailed(false);
    const report = statementModel({ rows, emi, plot, party, type, companyName, companyAddress, statementDetails });
    try {
      let result;
      if (kind === 'copy') { result = await writeLedgerClipboard({ html: statementHtml(report, currentLogo), plain: statementRows(report).map(row => row.map(v => text(safeExportText(v)).replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\n') }); result = result === 'rich' ? 'Copied!' : 'Copied as text'; }
      if (kind === 'excel') { await exportStatementExcel(report, currentLogo); result = 'Excel downloaded'; }
      if (kind === 'csv') { downloadStatement(statementCsv(report), `${report.filename}.csv`, 'text/csv;charset=utf-8'); result = 'CSV downloaded'; }
      if (kind === 'print') { printStatement(report, currentLogo); result = 'Print opened'; }
      if (request.current === token) setStatus(result || '');
    } catch (error) { if (request.current === token) { setStatus(error?.message || 'Export failed.'); setFailed(true); } }
    finally { operation.current = false; setWorking(''); }
  }
  return <div className="tx-copy-tools">
    {missingStatement && <span className="tx-copy-status text-danger" role="status">Statement details missing. Update GetTransactionDetails API.</span>}
    {status && <span className={`tx-copy-status ${failed ? 'text-danger' : 'text-success'}`} role="status">{status}</span>}
    { [['copy','Copy'],['excel','Excel'],['csv','Export CSV'],['print','Print']].map(([kind,label]) => <button key={kind} type="button" className={`btn btn-sm tx-copy-btn tx-export-${kind}`} disabled={disabled || missingStatement || !!working} onClick={() => run(kind)} title={`${label} transaction statement`}><ExportIcon kind={kind}/><span>{working === kind ? 'Please wait...' : label}</span></button>) }
  </div>;
}

function Ledger({ rows, customer, loading, selected, manage = false, canEdit, canDelete, busy, onEdit, onDelete, onReceipt, tableRef }) {
  const actionCount = manage && (canEdit || canDelete) ? 1 : 0;
  const baseCount = customer ? 8 : 7;
  const totals = rows.reduce((acc, row) => ({ dr: acc.dr + numeric(row.DR), cr: acc.cr + numeric(row.CR) }), { dr: 0, cr: 0 });
  return <div className="tx-table-wrap"><table ref={tableRef} className="table table-bordered table-hover align-middle tx-table tx-ledger mb-0">
    <colgroup>
      <col className="tx-col-sr" /><col className="tx-col-date" /><col className="tx-col-particular" />
      {customer && <col className="tx-col-receipt" />}<col className="tx-col-remark" />
      <col className="tx-col-money" /><col className="tx-col-money" /><col className="tx-col-balance" />
      {actionCount > 0 && <col className="tx-col-action" />}
    </colgroup>
    <thead><tr><th>Sr.No.</th><th>Date</th><th>{customer ? 'Particular' : 'Transaction Type'}</th>{customer && <th>Rec.No.</th>}<th>Remark</th><th className="text-end">Debit</th><th className="text-end">Credit</th><th className="text-end">Balance</th>{actionCount > 0 && <th className="text-center">Action</th>}</tr></thead>
    <tbody>{rows.map((row, i) => {
      const validId = idValid(row.SRNO);
      const debit = isDebit(row);
      return <tr key={`${text(row.SRNO)}-${i}`}>
        <td data-label="Sr.No.">{text(row.SRNOXT ?? i + 1)}</td><td data-label="Date" className="tx-date">{displayDate(row.SHOW_DATE || row.BOOKING_DATE || row.TDATE)}</td>
        <td data-label={customer ? 'Particular' : 'Transaction Type'}>{text(customer ? row.REMARK ?? row.TRANS_TYPE : row.TTYPE ?? row.TRANS_TYPE)}</td>
        {customer && <td data-label="Receipt No.">{!manage && validId && text(row.RECEIPT_NO) ? <button type="button" className="btn btn-link p-0 tx-receipt-link" onClick={() => onReceipt(row)} disabled={busy}>{text(row.RECEIPT_NO)}</button> : text(row.RECEIPT_NO)}</td>}
        <td data-label="Remark">{text(customer ? row.NARRATION : row.REMARK)}</td>
        <td data-label="Debit" className="text-end tx-money">{money(row.DR)}</td><td data-label="Credit" className="text-end tx-money">{money(row.CR)}</td><td data-label="Balance" className="text-end tx-money">{money(row.BALANCE)}</td>
        {actionCount > 0 && <td data-label="Action" className="tx-action-cell" data-protected={debit ? "true" : undefined}>{!debit && <div className="tx-action-group">
          {canEdit && <button type="button" className="btn btn-outline-warning btn-sm tx-action-btn" title="Edit transaction" aria-label={`Edit transaction ${text(row.SRNOXT ?? i + 1)}`} disabled={busy || !validId} onClick={() => onEdit(row)}><ActionIcon kind="edit" /></button>}
          {canDelete && <button type="button" className="btn btn-outline-danger btn-sm tx-action-btn" title="Delete transaction" aria-label={`Delete transaction ${text(row.SRNOXT ?? i + 1)}`} disabled={busy || !validId} onClick={() => onDelete(row)}><ActionIcon kind="delete" /></button>}
        </div>}</td>}
      </tr>;
    })}{rows.length === 0 && <tr><td colSpan={baseCount + actionCount} className="tx-empty text-center text-muted py-3">{loading ? 'Please wait, loading transactions...' : selected ? 'No transactions found.' : 'Select a customer, executive or franchise.'}</td></tr>}</tbody>
    {rows.length > 0 && <tfoot className="fw-bold text-danger"><tr><td colSpan={baseCount - 3} className="tx-total-label text-end">Total:</td><td data-label="Debit" className="text-end tx-money">{money(totals.dr)}</td><td data-label="Credit" className="text-end tx-money">{money(totals.cr)}</td><td className="tx-total-spacer" />{actionCount > 0 && <td className="tx-total-spacer" colSpan={actionCount} />}</tr></tfoot>}
  </table></div>;
}

function EmiSummary({ rows, plot, purchaseCode, loading, selected }) {
  const status = purchaseStatus(plot, selected ? purchaseCode : '');
  return <div className={`tx-panel tx-summary tx-status-${status.tone} mb-2`}><h5 className="tx-summary-title text-center mb-2">{status.label} {status.label !== 'RL' && text(plot.RL_TYPE).trim().toUpperCase() === 'RL' && <span className="badge bg-success">RL</span>}</h5>
    <div className="tx-table-wrap"><table className="table table-bordered table-hover tx-table tx-emi mb-0">
      <thead><tr><th>EMI Amt</th><th>Cost</th><th>Paid Amt</th><th>DP/Paid</th><th>No.EMI(Due)</th><th title="EMI Balance Amount">BE EMI(Due)</th><th>Next EMI Date</th></tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}><td data-label="EMI Amt">{money(r.EMI_AMT)}</td><td data-label="Cost">{money(r.TOTAL_COST)}</td><td data-label="Paid Amt">{money(r.TOTAL_PAID)}</td><td data-label="DP/Paid">{money(r.DOWN_PAYMENT)}</td><td data-label="No.EMI(Due)">{text(r.EMI_DUE_MONTH)}</td><td data-label="BE EMI(Due)">{money(r.EMI_AMOUNT_DUE)}</td><td data-label="Next EMI Date">{r.NEXT_EMI_DATE == null ? 'Closed' : displayDate(r.NEXT_EMI_DATE)}</td></tr>)}
      {!rows.length && <tr><td colSpan={7} className="tx-empty text-center text-muted">{loading ? 'Loading...' : selected ? 'No EMI details found.' : 'Select Customer'}</td></tr>}</tbody>
    </table></div>
  </div>;
}

// Transaction-only confirmation; shared alerts and other pages remain unchanged.
function TransactionConfirm({ data, onCancel, onConfirm }) {
  const dialog = useRef(null), cancelButton = useRef(null);
  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    cancelButton.current?.focus();
    return () => { if (el.open) el.close(); };
  }, []);
  const close = confirmed => {
    if (!dialog.current?.open) return;
    dialog.current.close();
    if (confirmed) onConfirm(); else onCancel();
  };
  const action = data.updating ? 'Update' : 'Save';
  const amount = value => numeric(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fields = data.customer ? [
    ['Pay By', data.paymentMethod], ['Receipt No.', data.body.RECEIPT_NO], ['Commission', `₹${money(data.body.COM_AMT)}`]
  ] : [['Type', data.body.TRANSACTION_TYPE], ['Date', displayDate(data.body.TRAN_DATE)]];
  return <dialog ref={dialog} className="tx-confirm-dialog" aria-labelledby="tx-confirm-title" aria-describedby="tx-confirm-description" onCancel={event => { event.preventDefault(); close(false); }}>
    <div className="tx-confirm-icon" aria-hidden="true"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M5 3l2 2 2-2 3 2 3-2 2 2 2-2v18l-2-2-2 2-3-2-3 2-2-2-2 2z"/><path d="M9 8h6M9 11h6M9 8c5 0 5 6 0 6l5 4"/></svg></div>
    <h2 id="tx-confirm-title" className="tx-confirm-title">{action} Transaction?</h2>
    <p id="tx-confirm-description" className="tx-confirm-subtitle">You are about to {data.updating ? 'update' : 'record'} { /^[aeiou]/i.test(data.body.TRANSACTION_TYPE) ? 'an' : 'a'} {data.body.TRANSACTION_TYPE} {data.customer ? 'payment' : 'transaction'}.</p>
    <div className="tx-confirm-amount" aria-label={`Amount: ${amount(data.body.PAY_AMOUNT)} rupees`}>₹{amount(data.body.PAY_AMOUNT)}</div>
    <div className="tx-confirm-summary">
      <div className="tx-confirm-party"><div className="tx-confirm-name">{data.name}</div>{data.meta && <div className="tx-confirm-meta">{data.meta}</div>}</div>
      <div className={`tx-confirm-fields${data.customer ? '' : ' tx-confirm-fields-two'}`}>{fields.map(([label, value]) => <div key={label}><div className="tx-confirm-label">{label}</div><div className="tx-confirm-value">{value || '—'}</div></div>)}</div>
    </div>
    <div className="tx-confirm-actions"><button ref={cancelButton} type="button" className="btn tx-confirm-cancel" onClick={() => close(false)}>Cancel</button><button type="button" className="btn tx-confirm-save" onClick={() => close(true)}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>Yes, {action}</button></div>
  </dialog>;
}

export function TransactionSavedDialog({ data, onClose, onSendSms }) {
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => { if (element.open) element.close(); };
  }, []);
  function close(sendSms) {
    if (!dialog.current?.open) return;
    dialog.current.close();
    if (sendSms) onSendSms(data);
    else onClose();
  }
  return <dialog ref={dialog} className="tx-saved-dialog" aria-labelledby="tx-saved-title" onCancel={event => { event.preventDefault(); close(false); }}>
    <h2 id="tx-saved-title">{data.message}</h2>
    <div className="tx-saved-actions">
      <button type="button" className="btn btn-outline-secondary" onClick={() => close(false)}>OK</button>
      <button type="button" className="btn btn-danger" onClick={() => close(true)}>Send SMS?</button>
    </div>
  </dialog>;
}

export default function TransactionPage({ companySelection, menuList = [], statementLogoUrl, statementCompanyName, statementCompanyAddress, receiptAssetBaseUrl, receiptQrUrl }) {
  const cpCode = text(companySelection?.selected?.code).trim();
  const permission = getPagePermission(menuList, menuId) || {};
  if (cpCode !== '0' && !idValid(cpCode)) return <div className="page-content"><div className="alert alert-warning">Select a company to view transactions.</div></div>;
  if (!permission.canView) return <div className="page-content"><div className="alert alert-warning">You do not have permission to view Transaction Entry.</div></div>;
  // Remount on company changes so previous company data and form IDs cannot leak into the new selection.
  return <TransactionContent key={cpCode} cpCode={cpCode} permission={permission} companyName={statementCompanyName || companySelection?.selected?.name || companySelection?.selected?.label} companyAddress={statementCompanyAddress || companySelection?.selected?.address} logoUrl={statementLogoUrl} receiptAssetBaseUrl={receiptAssetBaseUrl} receiptQrUrl={receiptQrUrl} />;
}

function TransactionContent({ cpCode, permission, companyName, companyAddress, logoUrl, receiptAssetBaseUrl, receiptQrUrl }) {
  const [page, setPage] = useState(null);
  const [type, setType] = useState('Customer');
  const [typeExpanded, setTypeExpanded] = useState(false);
  const [partyKey, setPartyKey] = useState('');
  const [details, setDetails] = useState(emptyDetails);
  const [form, setForm] = useState(() => freshForm('Customer'));
  const [masterLoading, setMasterLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmation, setConfirmation] = useState(null);
  const [savedTransaction, setSavedTransaction] = useState(null);
  const [error, setError] = useToastState('', 'error');
  const [notice, setNotice] = useToastState('', 'success');
  const [refresh, setRefresh] = useState(0);
  const [editOpen, setEditOpen] = useState(false);
  const [receiptRow, setReceiptRow] = useState(null);
  const [receiptLoading, setReceiptLoading] = useState(false);
  const [masterRefresh, setMasterRefresh] = useState(0);
  const active = useRef(true), operation = useRef(false), smsOperation = useRef(false), formRef = useRef(null);
  const customer = type === 'Customer';
  const canEdit = Boolean(permission.canEdit), canDelete = Boolean(permission.canDelete);
  const locked = busy || Boolean(confirmation) || masterLoading || detailLoading || receiptLoading;
  const closeEdit = React.useCallback(() => setEditOpen(false), []);
  const closeReceipt = React.useCallback(() => setReceiptRow(null), []);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setMasterLoading(true); setError('');
    Promise.resolve().then(() => getTransactionPageData(cpCode, controller.signal)).then(result => {
      if (!current) return;
      if (result?.success === false) throw new Error(result.message || 'Unable to load parties.');
      const data = unwrap(result) || {};
      setPage({ customers: list(data.customers), executives: list(data.executives), franchises: list(data.franchises), payByBanks: data.payByBanks || [] });
    }).catch(e => { if (current && e.name !== 'AbortError') setError(e.message || 'Unable to load parties.'); })
      .finally(() => { if (current) setMasterLoading(false); });
    return () => { current = false; controller.abort(); };
  }, [cpCode, masterRefresh]);

  const partyOptions = useMemo(() => {
    const rows = (type === 'Customer' ? page?.customers : type === 'Executive' ? page?.executives : page?.franchises) || [];
    const options = new Map();
    rows.forEach(row => {
      const custCode = text(row.CUST_CODE ?? row.MEMB_CODE ?? row.CODE).trim();
      const soldSrno = text(row.SRNO).trim();
      const plotSrno = text(row.PLOT_SRNO).trim();
      // Customer selector identifies a sale/order, not a person. One customer may own multiple plots.
      const value = type === 'Customer' ? soldSrno : custCode;
      if (!value || !custCode || (type === 'Customer' && !idValid(soldSrno))) return;
      const label = text(row.CUST_DETAILS ?? row.NAME_DTL ?? row.MEMB_NAME ?? row.NAME ?? custCode);
      const cancelled = type === 'Customer' && ['2', '3'].includes(text(row.PURCHASE_CODE));
      options.set(value, { value, label: `${label}${cancelled ? ' ❌' : ''}`, ...partyDisplay(row, label, type === 'Customer'), cancelled, custCode, soldSrno, plotSrno, source: row, purchaseCode: text(row.PURCHASE_CODE).trim() });
    });
    return [...options.values()];
  }, [page, type]);
  const party = partyOptions.find(option => option.value === partyKey);
  const detailCode = party?.value || '';
  const plot = details.plot[0] || {};
  const commission = numeric(plot.COMMISSION);
  const commissionAmount = numeric(form.PAY_AMOUNT) * commission / 100;
  const banks = [...new Set((Array.isArray(page?.payByBanks) ? page.payByBanks : []).map(r => typeof r === 'string' ? r : text(normalize(r).CHQ_BANK)).filter(Boolean))];

  useEffect(() => {
    let current = true;
    const controller = new AbortController();
    setDetails(emptyDetails()); setReady(false); setDetailLoading(false);
    if (!detailCode) return () => controller.abort();
    setDetailLoading(true); setError('');
    Promise.resolve().then(() => getTransactionDetails(cpCode, type, detailCode, controller.signal)).then(result => {
      if (!current) return;
      if (result?.success === false) throw new Error(result.message || 'Unable to load transactions.');
      const data = unwrap(result);
      if (customer && (!data || Array.isArray(data) || !Array.isArray(data.transactions))) throw new Error('Unexpected customer transaction response.');
      if (!customer && !Array.isArray(data)) throw new Error('Unexpected executive/franchise transaction response.');
      setDetails(customer ? { plot: list(data.plot), emi: list(data.emi), transactions: list(data.transactions), statementDetails: normalize(Array.isArray(data.statementDetails) ? data.statementDetails[0] : data.statementDetails), statementLogoUrl: text(data.statementLogoUrl) } : { ...emptyDetails(), transactions: list(data) });
      setReady(true);
    }).catch(e => { if (current && e.name !== 'AbortError') setError(e.message || 'Unable to load details.'); })
      .finally(() => { if (current) setDetailLoading(false); });
    return () => { current = false; controller.abort(); };
  }, [cpCode, type, detailCode, customer, refresh]);

  function resetSelection(nextType, nextKey = '') {
    setType(nextType); setPartyKey(nextKey); setDetails(emptyDetails()); setReady(false);
    setForm(freshForm(nextType)); setEditOpen(false); setReceiptRow(null); setError(''); setNotice('');
  }
  function changeField(key, value) { setForm(prev => ({ ...prev, [key]: value, ...(key === 'PAY_BY' && value === 'Cash' ? { CHQ_BANK: '', UTR_NO: '' } : {}) })); }
  const bind = name => ({ id: `tx-${name}`, name, className: 'form-control form-control-sm', value: form[name], onChange: e => changeField(name, e.target.value) });
  const selectBind = name => ({ ...bind(name), className: 'form-select form-select-sm' });

  function edit(row) {
    if (!canEdit || !ready || locked || !idValid(row.SRNO) || isDebit(row)) return;
    setForm({ SRNO: text(row.SRNO), TRANSACTION_TYPE: text(row.TTYPE || row.TRANS_TYPE), TRAN_DATE: dateInputValue(row.SHOW_DATE || row.BOOKING_DATE || row.TDATE), CHEQUE_DATE: dateInputValue(row.CHEQUE_DATE), PAY_BY: text(row.PAY_BY || 'Bank'), CHQ_BANK: text(row.CHQ_BANK), UTR_NO: text(row.UTR_NO), RECEIPT_NO: text(row.RECEIPT_NO), PAY_AMOUNT: amountOf(row), REMARK: text(customer ? row.NARRATION_NEW ?? row.NARRATION ?? '' : row.REMARK) });
    setEditOpen(false); setError(''); setNotice('');
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function submit(event) {
    event.preventDefault();
    if (!canEdit || operation.current || locked) return;
    setError(''); setNotice('');
    if (!party || !ready) return setError(`Select ${type} and load transaction details first.`);
    if (customer && (!idValid(party.soldSrno) || !idValid(party.plotSrno))) return setError('Selected customer is missing valid SOLD_SRNO or PLOT_SRNO.');
    if (!transactionTypes(customer).includes(form.TRANSACTION_TYPE)) return setError('Select a valid transaction type.');
    if (!validDateInput(form.TRAN_DATE)) return setError('Enter a valid Transaction Date (dd/mm/yyyy).');
    if (!form.PAY_AMOUNT.trim() || !Number.isFinite(Number(form.PAY_AMOUNT)) || Number(form.PAY_AMOUNT) <= 0) return setError('Enter a valid positive amount.');
    if (customer && !paymentMethods.includes(form.PAY_BY)) return setError('Select a valid payment method.');
    if (customer && !validDateInput(form.CHEQUE_DATE)) return setError('Enter a valid Pay By Date (dd/mm/yyyy).');
    if (customer && !form.RECEIPT_NO.trim()) return setError('Enter receipt number.');
    if (customer && form.PAY_BY === 'Cheque' && !form.UTR_NO.trim()) return setError('Enter cheque number.');
    if (form.SRNO !== '0') {
      const existing = details.transactions.find(r => text(r.SRNO) === form.SRNO);
      if (!existing) return setError('Selected transaction is no longer available.');
      if (isDebit(existing)) return setError('Debit transactions cannot be edited.');
    }
    const body = { ...form, TRAN_DATE: iso(form.TRAN_DATE), CPCODE: cpCode, CUST_EXECTIVE: type, CUST_CODE: party.custCode, PLOT_SRNO: customer ? party.plotSrno : (party.plotSrno || '0'), SOLD_SRNO: customer ? party.soldSrno : (party.soldSrno || '0'), COM_AMT: customer ? commissionAmount.toFixed(2) : '0', PAY_BY: customer ? form.PAY_BY : 'Bank', CHQ_BANK: customer && form.PAY_BY !== 'Cash' ? form.CHQ_BANK.trim() : '', UTR_NO: customer && form.PAY_BY !== 'Cash' ? form.UTR_NO.trim() : '', RECEIPT_NO: customer ? form.RECEIPT_NO.trim() : '', CHEQUE_DATE: iso(customer ? form.CHEQUE_DATE : form.TRAN_DATE), REMARK: form.REMARK.trim() };
    // Snapshot the validated payload so the displayed amount and submitted data match.
    const project = text(plot.PROJECT_DTL || plot.PROJECT_NAME).trim();
    const plotNo = party.plotLabel || text(plot.PLOT_NO).trim();
    operation.current = true;
    setConfirmation({ body, customer, updating: form.SRNO !== '0', name: party.name || party.label,
      meta: customer ? [project, plotNo && `Plot: ${plotNo}`].filter(Boolean).join(' | ') : type,
      paymentMethod: form.PAY_BY === 'Bank' ? 'State Bank of India' : form.PAY_BY });
  }

  function cancelConfirmation() {
    setConfirmation(null); operation.current = false;
  }

  async function saveConfirmed(data) {
    if (!data || !operation.current || !active.current) return;
    const { body, customer: savedCustomer, updating } = data;
    setConfirmation(null); setBusy(true);
    let closeLoading = () => {};
    try {
      closeLoading = showLoadingAlert(`${updating ? 'Updating' : 'Saving'} transaction...`);
      const result = await saveTransaction(body);
      if (result?.success === false) throw new Error(result.message || 'Transaction could not be saved.');
      if (!active.current) return;
      const message = result?.message || (updating ? 'Transaction updated successfully' : 'Transaction added successfully');
      const transactionSrno = updating ? text(body.SRNO) : text(result?.transactionSrno);
      if (!updating && savedCustomer && idValid(transactionSrno)) setSavedTransaction({ message, srno: transactionSrno });
      else setNotice(message);
      setForm(freshForm(body.CUST_EXECTIVE)); setReady(false); setRefresh(n => n + 1);
    } catch (e) { if (active.current) setError(e.message || 'Transaction could not be saved.'); }
    finally { closeLoading(); operation.current = false; if (active.current) setBusy(false); }
  }

  async function sendSavedTransactionSms(data) {
    setSavedTransaction(null);
    if (!data || smsOperation.current) return;
    smsOperation.current = true;
    const closeLoading = showLoadingToast('Sending SMS...', 'top-right');
    try {
      const result = await sendTransactionSms(cpCode, data.srno);
      if (result?.success === false) throw new Error(result.message || 'SMS sending failed.');
      closeLoading();
      showToast('success', result?.message || 'SMS sent successfully.', 'top-right');
    } catch (e) {
      closeLoading();
      showToast('error', e.message || 'SMS sending failed. Please try again.', 'top-right');
    } finally { smsOperation.current = false; }
  }

  async function remove(row) {
    if (!canDelete || operation.current || locked || !ready || !idValid(row.SRNO)) return;
    const existing = details.transactions.find(r => text(r.SRNO) === text(row.SRNO));
    if (!existing || isDebit(existing)) return;
    if (!await confirmAction(`Are you sure you want to delete the entry of Rs. ${money(amountOf(row))}?`, { confirmButtonText: 'Yes, Delete' })) return;
    operation.current = true; setBusy(true); setError(''); setNotice(''); setEditOpen(false);
    const closeLoading = showLoadingAlert('Deleting transaction...');
    try {
      const result = await deleteTransaction(cpCode, text(row.SRNO), type);
      if (result?.success === false) throw new Error(result.message || 'Transaction could not be deleted.');
      if (!active.current) return;
      setNotice(result?.message || 'Transaction deleted successfully.'); setForm(freshForm(type)); setReady(false); setRefresh(n => n + 1);
    } catch (e) { if (active.current) setError(e.message || 'Transaction could not be deleted.'); }
    finally { closeLoading(); operation.current = false; if (active.current) setBusy(false); }
  }

  function openReceipt(row) {
    if (!customer || locked || !idValid(row.SRNO)) return;
    setError('');
    setReceiptRow({ SRNO: text(row.SRNO) });
  }

  const ledgerProps = { rows: details.transactions, customer, loading: detailLoading, selected: !!party, canEdit, canDelete, busy: locked || !ready, onEdit: edit, onDelete: remove, onReceipt: openReceipt };
  return <div className="page-content tx-page"><div className="container-fluid">
    <style>{`
/* Compact transaction confirmation: native modal keeps background controls inert. */
.tx-page .tx-confirm-dialog{--tx-confirm-accent:#087f70;--tx-confirm-button:#087f70;--tx-confirm-icon-bg:#e1f4ef;--tx-confirm-muted:#687384;--tx-confirm-ink:#344054;--tx-confirm-bg:#fff;--tx-confirm-summary:#f5f6f8;--tx-confirm-line:#e0e3e8;--tx-confirm-cancel:#eff2f7;box-sizing:border-box;width:380px;max-width:calc(100% - 28px);max-height:calc(100% - 28px);margin:auto;padding:24px;border:0;border-radius:10px;background:var(--tx-confirm-bg);color:var(--tx-confirm-ink);font-family:inherit;text-align:center;box-shadow:0 14px 48px rgba(0,0,0,.2);overflow:auto;overscroll-behavior:contain}
.tx-page .tx-confirm-dialog::backdrop{background:rgba(0,0,0,.42)}
.tx-page .tx-confirm-icon{display:flex;align-items:center;justify-content:center;width:60px;height:60px;margin:0 auto 12px;border-radius:50%;background:var(--tx-confirm-icon-bg);color:var(--tx-confirm-accent)}
.tx-page .tx-confirm-title{margin:0 0 4px;font-size:20px;font-weight:600;line-height:1.3;color:var(--tx-confirm-ink)}
.tx-page .tx-confirm-subtitle{margin:0;font-size:13px;line-height:1.4;color:var(--tx-confirm-muted)}
.tx-page .tx-confirm-amount{margin:14px 0;font-size:32px;line-height:1.15;font-weight:650;color:var(--tx-confirm-accent);font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.tx-page .tx-confirm-summary{padding:12px;border-radius:8px;background:var(--tx-confirm-summary)}
.tx-page .tx-confirm-party{display:flex;flex-direction:column;gap:2px;align-items:center}
.tx-page .tx-confirm-name{margin:0;font-size:15px;line-height:1.2;font-weight:600;color:var(--tx-confirm-ink);overflow-wrap:anywhere;max-width:100%}
.tx-page .tx-confirm-meta{margin:0;font-size:12px;line-height:1.2;color:var(--tx-confirm-muted);overflow-wrap:anywhere;max-width:100%}
.tx-page .tx-confirm-fields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-top:10px;padding-top:10px;border-top:1px solid var(--tx-confirm-line)}
.tx-page .tx-confirm-fields-two{grid-template-columns:repeat(2,minmax(0,1fr))}
.tx-page .tx-confirm-label{margin:0 0 2px;font-size:11px;line-height:1.25;color:var(--tx-confirm-muted);overflow-wrap:anywhere}
.tx-page .tx-confirm-value{font-size:13px;line-height:1.3;font-weight:600;color:var(--tx-confirm-ink);overflow-wrap:anywhere}
.tx-page .tx-confirm-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:16px}
.tx-page .tx-confirm-actions .btn{display:flex;align-items:center;justify-content:center;gap:5px;min-height:40px;padding:8px;font-family:inherit;font-size:13px;font-weight:600;border:1px solid transparent;border-radius:5px;line-height:1.3}
.tx-page .tx-confirm-actions .tx-confirm-cancel{background:var(--tx-confirm-cancel);color:var(--tx-confirm-ink)}
.tx-page .tx-confirm-actions .tx-confirm-save{background:var(--tx-confirm-button);color:#fff}
.tx-page .tx-confirm-actions .btn:hover{filter:brightness(.94)}
.tx-page .tx-confirm-actions .btn:focus-visible{outline:2px solid var(--tx-confirm-accent);outline-offset:2px;box-shadow:none}
:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page .tx-confirm-dialog,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-confirm-dialog{color-scheme:dark;--tx-confirm-accent:#70e0c8;--tx-confirm-button:#087f70;--tx-confirm-icon-bg:#23483e;--tx-confirm-muted:#aab7c8;--tx-confirm-ink:#e3eaf3;--tx-confirm-bg:#222830;--tx-confirm-summary:#2b333e;--tx-confirm-line:#414b59;--tx-confirm-cancel:#343e4d}
@media(max-width:360px){.tx-page .tx-confirm-dialog{padding:16px}.tx-page .tx-confirm-amount{font-size:28px}.tx-page .tx-confirm-fields{gap:4px}}
.tx-page .tx-saved-dialog{box-sizing:border-box;width:460px;max-width:calc(100% - 28px);margin:auto;padding:22px;border:0;border-radius:8px;background:#fff;color:#344054;text-align:center;box-shadow:0 14px 48px rgba(0,0,0,.2)}
.tx-page .tx-saved-dialog::backdrop{background:rgba(0,0,0,.42)}
.tx-page .tx-saved-dialog h2{font-size:18px;font-weight:500;line-height:1.4;margin:0 0 18px}
.tx-page .tx-saved-actions{display:flex;justify-content:center;gap:8px}
.tx-page .tx-saved-actions .btn{min-width:84px}
.tx-page .tx-layout{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;align-items:start}
@media(min-width:1200px){.tx-page .tx-layout{grid-template-columns:minmax(280px,25%) minmax(0,1fr)}}
.tx-page .tx-layout>div,.tx-page .card,.tx-page .card-body,.tx-page .tx-panel{min-width:0}
.tx-page .tx-layout .card-header{padding:9px 12px}
.tx-page .tx-layout .card-title{font-size:15px;line-height:1.3}
.tx-page .tx-entry .card-body{padding:10px 12px}
.tx-page .tx-details .card-body{padding:8px}
.tx-page .tx-details-header{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.tx-page .tx-copy-tools{display:flex;align-items:center;justify-content:flex-end;gap:7px;flex-wrap:wrap;margin-left:auto}
.tx-page .tx-copy-status{font-size:11px;line-height:1.25}
.tx-page .tx-copy-btn{display:inline-flex;align-items:center;justify-content:center;gap:5px;background:#e2e9fb;color:#386ac8;border:1px solid transparent;border-radius:4px;padding:4px 10px;font-size:12px;font-weight:500;line-height:1.4;white-space:nowrap;min-height:28px}
.tx-page .tx-copy-btn:hover:not(:disabled){background:#d0ddfa;color:#204ca3}
.tx-page .tx-export-excel{background:#d7f4ec;color:#07836d}
.tx-page .tx-export-excel:hover:not(:disabled){background:#bcebdd;color:#066b59}
.tx-page .tx-export-print{background:#e5e7ec;color:#405174}
.tx-page .tx-export-print:hover:not(:disabled){background:#d4d9e2;color:#293a58}
.tx-page .tx-copy-btn:focus-visible{outline:2px solid #386ac8;outline-offset:2px}
.tx-page .tx-copy-btn:disabled{opacity:.55;cursor:not-allowed}
.tx-page .tx-entry .form-label{font-size:11.5px;line-height:1.25;margin-bottom:3px;font-weight:500}
.tx-page .tx-entry .form-control,.tx-page .tx-entry .form-select{font-size:12px;min-height:31px;height:31px;padding-top:4px;padding-bottom:4px;min-width:0}
.tx-page .tx-entry .form-select{padding-right:24px}
.tx-page .tx-date-input{position:relative;flex-wrap:nowrap;min-width:0}
.tx-page .tx-date-input .form-control{padding-left:6px;padding-right:3px;font-variant-numeric:tabular-nums}
.tx-page .tx-date-input .tx-calendar-btn{height:31px;padding:3px 6px;display:flex;align-items:center;justify-content:center;flex-shrink:0}
.tx-page .tx-date-input .tx-native-picker{position:absolute;bottom:0;right:0;width:1px;height:1px;padding:0;border:0;opacity:0;pointer-events:none}
.tx-page .tx-entry .tx-party-field{min-width:0;overflow-wrap:anywhere}
.tx-page .tx-entry .tx-party-field button{max-width:100%;font-size:12px;white-space:normal;overflow-wrap:anywhere}
.tx-page .tx-entry .tx-party-field .mb-3{margin-bottom:0!important}
.tx-page .tx-entry .tx-entry-header{display:flex;align-items:center;justify-content:space-between;gap:6px}
.tx-page .tx-entry .tx-type-toggle{display:inline-flex;align-items:center;gap:4px;flex-shrink:0;padding:2px 6px;min-height:24px;font-size:11.5px;line-height:1.4;color:var(--bs-body-color);background:transparent;border:1px solid var(--bs-border-color,#cbd5e1);border-radius:4px}
.tx-page .tx-entry .tx-type-toggle:hover{background:var(--bs-tertiary-bg,#f3f4f6)}
.tx-page .tx-entry .tx-type-toggle svg{transition:transform .15s ease}
.tx-page .tx-entry .tx-type-toggle[aria-expanded=true] svg{transform:rotate(180deg)}
.tx-page .tx-entry .tx-party-loading{display:flex;align-items:center;gap:7px;min-height:31px;padding:4px 8px;font-size:12px;background:var(--bs-tertiary-bg,#f3f4f6);color:var(--bs-secondary-color,#64748b);border:1px solid var(--bs-border-color,#cbd5e1);border-radius:4px}
.tx-page .tx-entry .tx-party-loading .spinner-border{width:12px;height:12px;flex-shrink:0}
.tx-page .tx-entry .tx-party-loading .tx-party-chevron{margin-left:auto;flex-shrink:0}
.tx-page .tx-entry .tx-plot-mini{padding:5px 8px;background:var(--bs-tertiary-bg,#f6f7f9);border-radius:4px;font-size:11.5px;line-height:1.4;overflow-wrap:anywhere}
.tx-page .tx-entry .tx-plot-meta{display:flex;justify-content:space-between;flex-wrap:wrap;gap:2px 8px}
.tx-page .tx-entry .tx-plot-project{margin-top:2px}


.tx-page .tx-party-select{position:relative;min-width:0}
.tx-page .tx-party-select .tx-party-trigger{display:flex;align-items:center;gap:7px;width:100%;min-width:0;height:31px;padding:4px 8px;border:1px solid var(--bs-border-color,#cbd5e1);border-radius:4px;background:var(--bs-body-bg,#fff);color:var(--bs-body-color);text-align:left;white-space:nowrap}
.tx-page .tx-party-trigger:disabled{opacity:.65;cursor:not-allowed}
.tx-page .tx-party-trigger svg{flex-shrink:0;margin-left:auto}
.tx-page .tx-party-name{display:block;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;line-height:1.4}
.tx-page .tx-party-popup{position:absolute;z-index:1050;top:100%;left:0;right:0;min-width:0;margin-top:3px;background:var(--bs-body-bg,#fff);border:1px solid var(--bs-border-color,#cbd5e1);border-radius:5px;box-shadow:0 5px 16px rgba(0,0,0,.14)}
.tx-page .tx-party-search{padding:6px;border-bottom:1px solid var(--bs-border-color,#cbd5e1)}
.tx-page .tx-party-results{max-height:260px;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain}
.tx-page .tx-party-select .tx-party-option{display:block;width:100%;padding:7px 8px;text-align:left;border:0;border-bottom:1px solid var(--bs-border-color,#e5e7eb);background:transparent;color:var(--bs-body-color);line-height:1.35}
.tx-page .tx-party-option:hover,.tx-page .tx-party-option:focus-visible,.tx-page .tx-party-option.is-selected{background:var(--bs-tertiary-bg,#f1f3f5)}
.tx-page .tx-option-heading{display:flex;justify-content:space-between;align-items:start;gap:5px;font-weight:500;overflow-wrap:anywhere}
.tx-page .tx-option-meta{display:flex;justify-content:space-between;flex-wrap:wrap;gap:2px 6px;font-size:10.5px;color:var(--bs-secondary-color,#64748b);margin-top:2px}
.tx-page .tx-party-mobile{display:inline-flex;align-items:center;gap:4px;color:var(--bs-secondary-color,#64748b)}
.tx-page .tx-party-mobile svg{flex-shrink:0}
.tx-page .tx-party-plot{margin-left:auto}
.tx-page .tx-plot-project{display:flex;align-items:baseline;justify-content:space-between;gap:6px}
.tx-page .tx-plot-project>span{min-width:0;overflow-wrap:anywhere}
.tx-page .tx-plot-commission{flex-shrink:0;white-space:nowrap}

.tx-page .tx-form fieldset{min-width:0;padding:0;margin:0;border:0}
.tx-page .tx-form .row{--bs-gutter-x:8px;--bs-gutter-y:8px}
.tx-page .tx-form .row>div{min-width:0}
.tx-page .tx-entry .btn-sm{font-size:12px;min-height:30px}
.tx-page .tx-panel{border:1px solid var(--bs-border-color,#cbd5e1);padding:6px;border-radius:4px}
.tx-page .tx-summary-title{font-size:15px;line-height:1.3}
/* Purchase status colors apply to the entire EMI summary, not the ledger. */
.tx-page .tx-summary{--tx-status-bg:var(--bs-body-bg,#fff);--tx-status-border:var(--bs-border-color,#cbd5e1);--tx-status-ink:var(--bs-body-color,#18252d);--tx-status-head:#a1b9c6;background:var(--tx-status-bg);border-color:var(--tx-status-border)}
.tx-page .tx-status-cancelled{--tx-status-bg:#fff1f2;--tx-status-border:#f3a4aa;--tx-status-ink:#991b1b;--tx-status-head:#fecdd3}
.tx-page .tx-status-positive{--tx-status-bg:#edf9f0;--tx-status-border:#91cfa5;--tx-status-ink:#166534;--tx-status-head:#bbebca}
.tx-page .tx-status-token{--tx-status-bg:#fff8e5;--tx-status-border:#e9c46a;--tx-status-ink:#854d0e;--tx-status-head:#fde6a1}
.tx-page .tx-status-rl{--tx-status-bg:#eff6ff;--tx-status-border:#93b8ee;--tx-status-ink:#1e40af;--tx-status-head:#bfdbfe}
.tx-page .tx-summary .tx-summary-title{color:var(--tx-status-ink);font-weight:600}
.tx-page .tx-summary .tx-emi{--bs-table-bg:var(--tx-status-bg);--bs-table-color:var(--tx-status-ink);--bs-table-border-color:var(--tx-status-border);--bs-table-hover-bg:var(--tx-status-head);--bs-table-hover-color:var(--tx-status-ink);border-color:var(--tx-status-border)}
.tx-page .tx-summary .tx-emi thead th{background:var(--tx-status-head);color:var(--tx-status-ink);border-color:var(--tx-status-border)}
.tx-page .tx-summary:not(.tx-status-neutral) .tx-emi tbody td{color:var(--tx-status-ink);border-color:var(--tx-status-border)}
.tx-page .tx-action-cell{text-align:center}
.tx-page .tx-modal-table .tx-action-group{display:flex;align-items:center;justify-content:center;gap:4px;flex-wrap:nowrap}
.tx-page .tx-modal-table .tx-action-group .tx-action-btn{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;flex:0 0 28px;white-space:nowrap}
.tx-page .tx-modal-table .tx-action-group .tx-action-btn svg{width:15px;height:15px}
.tx-page .tx-action-btn svg{flex-shrink:0}

.tx-page .tx-table-wrap{width:100%;min-width:0;container-type:inline-size}
.tx-page .tx-table{width:100%;max-width:100%;table-layout:fixed;font-size:11.5px;line-height:1.35}
.tx-page .tx-table th,.tx-page .tx-table td{padding:5px 4px;vertical-align:middle;white-space:normal!important;overflow-wrap:anywhere;word-break:normal;min-width:0!important}
.tx-page .tx-table thead th{background:#a1b9c6;color:#18252d;font-size:11px}
.tx-page .tx-table .tx-col-sr{width:5%}
.tx-page .tx-table .tx-col-date{width:11%}
.tx-page .tx-table .tx-col-receipt{width:15%}
.tx-page .tx-table .tx-col-remark{width:13%}
.tx-page .tx-table .tx-col-money{width:10%}
.tx-page .tx-table .tx-col-balance{width:11%}
.tx-page .tx-table .tx-col-action{width:76px}
.tx-page .tx-receipt-link{font-size:inherit;line-height:inherit;display:inline;max-width:100%;white-space:normal!important;overflow-wrap:anywhere;text-align:left;vertical-align:baseline}
.tx-page .tx-money{font-variant-numeric:tabular-nums}
.tx-page .tx-modal-table thead th{background:#98e776}
.tx-page .tx-modal-table .tx-col-receipt{width:12%}
.tx-page .tx-modal-table .tx-col-remark{width:10%}
.tx-page .tx-modal-table .tx-col-date{width:10%}
.tx-page .tx-modal-table .tx-col-sr{width:4%}
.tx-page .tx-modal-table .btn{font-size:11px;padding:3px 4px;max-width:100%;white-space:normal;overflow-wrap:anywhere}
/* Dark-mode palette follows the application's theme, not the OS preference.
   Supports Velzon data-layout-mode and Bootstrap data-bs-theme. All styles
   are scoped to this page; standalone receipt/statement exports stay white. */
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)){
  color-scheme:dark;
  --bs-body-color:#dce3ec;--bs-body-bg:#242a32;--bs-tertiary-bg:#2b333e;
  --bs-secondary-color:#aab7c8;--bs-border-color:#414b59;
  --tx-dark-card:#222830;--tx-dark-input:#2b323c;--tx-dark-ink:#e3eaf3;
  --tx-dark-muted:#aab7c8;--tx-dark-border:#414b59;--tx-dark-focus:#86abf8;
  --tx-dark-hover:#303e50;
  color:var(--tx-dark-ink);
}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .card,:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .modal-content{background:var(--tx-dark-card);color:var(--tx-dark-ink);border-color:var(--tx-dark-border)}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .card-header,:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .modal-header,:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .modal-footer{background:var(--tx-dark-card);color:var(--tx-dark-ink);border-color:var(--tx-dark-border)}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .card-title,:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .modal-title,:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .form-label{color:var(--tx-dark-ink)}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .form-control,:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .form-select,:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-party-select .tx-party-trigger,:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-party-popup{background-color:var(--tx-dark-input);color:var(--tx-dark-ink);border-color:var(--tx-dark-border)}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .form-select{background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath fill='none' stroke='%23b9c7d8' stroke-linecap='round' stroke-linejoin='round' stroke-width='2' d='m2 5 6 6 6-6'/%3E%3C/svg%3E")}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .form-control::placeholder{color:#a0adbe;opacity:1}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .form-control:disabled,:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .form-select:disabled,:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .form-control[readonly]{background-color:#29303a;color:#b8c4d3}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .form-control:focus,:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .form-select:focus,:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-party-trigger:focus-visible,:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-type-toggle:focus-visible,:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-calendar-btn:focus-visible{border-color:var(--tx-dark-focus);outline:2px solid var(--tx-dark-focus);outline-offset:1px;box-shadow:none}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-party-popup{box-shadow:0 8px 24px #0008}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-party-option:hover,:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-party-option:focus-visible,:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-party-option.is-selected{background:var(--tx-dark-hover);color:#eef4ff}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-party-option.is-selected .tx-option-heading{color:#a9c6ff}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-plot-mini,:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-party-loading{background:#2b3541;color:var(--tx-dark-ink);border:1px solid var(--tx-dark-border)}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-party-mobile,:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-option-meta,:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .text-muted{color:var(--tx-dark-muted)!important}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-plot-commission{color:#8fe4c7}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-type-toggle,:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-calendar-btn{color:#c5d6ef;background:#2b323c;border-color:#53637a}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-type-toggle:hover,:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-calendar-btn:hover{background:#36455a;color:#fff}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-panel{border-color:var(--tx-dark-border)}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-summary{--tx-status-bg:#28323d;--tx-status-border:#4a596a;--tx-status-ink:#d5e3f3;--tx-status-head:#384b60}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-status-cancelled{--tx-status-bg:#33252d;--tx-status-border:#754451;--tx-status-ink:#ffb5bd;--tx-status-head:#50313c}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-status-positive{--tx-status-bg:#203630;--tx-status-border:#386654;--tx-status-ink:#a5e9c5;--tx-status-head:#294b3d}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-status-token{--tx-status-bg:#382f23;--tx-status-border:#796038;--tx-status-ink:#ffda8e;--tx-status-head:#53422b}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-status-rl{--tx-status-bg:#253449;--tx-status-border:#47648a;--tx-status-ink:#b4d2ff;--tx-status-head:#344b69}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-summary .tx-emi th,:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-summary .tx-emi td{background:var(--tx-status-bg);color:var(--tx-status-ink);border-color:var(--tx-status-border);box-shadow:none}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-summary .tx-emi thead th{background:var(--tx-status-head);color:var(--tx-status-ink)}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-summary .tx-emi tbody tr:hover td{background:var(--tx-status-head)}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-summary .tx-emi td[data-label]::before{color:var(--tx-status-ink)}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-ledger{--bs-table-color:var(--tx-dark-ink);--bs-table-bg:var(--tx-dark-card);--bs-table-border-color:var(--tx-dark-border);--bs-table-hover-bg:var(--tx-dark-hover);--bs-table-hover-color:#fff;border-color:var(--tx-dark-border)}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-ledger thead th{background:#34475c;color:#e3edf9;border-color:#4b5e74;box-shadow:none}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-modal-table .tx-ledger thead th{background:#294b3d;color:#b9f2d4;border-color:#426657}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-ledger tbody td,:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-ledger tfoot td{background:var(--tx-dark-card);color:var(--tx-dark-ink);border-color:var(--tx-dark-border);box-shadow:none}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-ledger tbody tr:nth-child(even) td{background:#272f39}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-ledger tbody tr:hover td{background:var(--tx-dark-hover)}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-ledger tfoot td{background:#2e3743;color:#ffb1a8}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-ledger .tx-receipt-link{color:#a9c9ff}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-ledger .tx-receipt-link:hover{color:#e0ecff;text-decoration:underline}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .text-danger{color:#ffaaa5!important}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .text-success{color:#8fe4c7!important}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-copy-btn{background:#283d5b;color:#bbd3ff;border-color:#43618b}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-copy-btn:hover:not(:disabled){background:#354f73;color:#e6f0ff}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-export-excel{background:#21473d;color:#a0efd2;border-color:#386d5b}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-export-excel:hover:not(:disabled){background:#2e594d;color:#d8ffef}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-export-print{background:#343e4d;color:#d6e1ef;border-color:#536176}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-export-print:hover:not(:disabled){background:#455369;color:#fff}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .tx-copy-btn:focus-visible{outline-color:var(--tx-dark-focus)}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .btn-primary{background:#435f9d;border-color:#6482bf;color:#fff}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .btn-primary:hover:not(:disabled){background:#5272b7;border-color:#86abf8}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .btn-success{background:#216b59;border-color:#3d947e;color:#edfff8}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .btn-success:hover:not(:disabled){background:#2c806b}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .btn-outline-warning{color:#ffda8e;border-color:#a88448}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .btn-outline-warning:hover:not(:disabled){background:#53422b;color:#fff0c6}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .btn-outline-danger{color:#ffb5bd;border-color:#a85a68}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .btn-outline-danger:hover:not(:disabled){background:#50313c;color:#ffe0e4}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .btn-light,:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .btn-secondary,:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .btn-dark{background:#343e4d;color:#e3edf9;border-color:#536176}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .btn-light:hover:not(:disabled),:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .btn-secondary:hover:not(:disabled),:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .btn-dark:hover:not(:disabled){background:#455369;color:#fff}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .btn-close{filter:invert(1) grayscale(100%) brightness(150%);opacity:.85}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .alert-success{background:#203a34;color:#a5e9c5;border-color:#386654}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .alert-danger{background:#392831;color:#ffb5bd;border-color:#754451}
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .alert-info{background:#253449;color:#b4d2ff;border-color:#47648a}
/* A receipt is a white paper preview even when the surrounding modal is dark. */
:is(:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark) .tx-page,.tx-page:is([data-bs-theme="dark"],[data-layout-mode="dark"],[data-theme="dark"],.dark-mode,.theme-dark,.dark)) .payment-receipt-sheet{color-scheme:light;background:#fff;color:#484d51;padding:12px;border-radius:4px}

/* Keep native table rows and all columns visible in narrow transaction panels. */
@container(max-width:620px){
  .tx-page .tx-table{font-size:10px;line-height:1.25;border-collapse:collapse}
  .tx-page .tx-table th,.tx-page .tx-table td{padding:3px 2px;overflow-wrap:anywhere;word-break:normal;white-space:normal!important}
  .tx-page .tx-table thead th{font-size:9.5px;line-height:1.2;font-weight:600}
  .tx-page .tx-details .tx-ledger .tx-col-sr{width:5.5%}
  .tx-page .tx-details .tx-ledger .tx-col-date{width:13%}
  .tx-page .tx-details .tx-ledger .tx-col-receipt{width:9%}
  .tx-page .tx-details .tx-ledger .tx-col-remark{width:10%}
  .tx-page .tx-details .tx-ledger .tx-col-money{width:13%}
  .tx-page .tx-details .tx-ledger .tx-col-balance{width:14.5%}
  .tx-page .tx-details .tx-ledger th:first-child,.tx-page .tx-details .tx-ledger td[data-label="Sr.No."]{text-align:center}
  .tx-page .tx-details .tx-emi th:nth-child(1){width:13%}
  .tx-page .tx-details .tx-emi th:nth-child(2){width:16%}
  .tx-page .tx-details .tx-emi th:nth-child(3){width:15%}
  .tx-page .tx-details .tx-emi th:nth-child(4){width:15%}
  .tx-page .tx-details .tx-emi th:nth-child(5){width:11%}
  .tx-page .tx-details .tx-emi th:nth-child(6){width:16%}
  .tx-page .tx-details .tx-emi th:nth-child(7){width:14%}
  .tx-page .tx-details .tx-emi th,.tx-page .tx-details .tx-emi td{text-align:center}
  .tx-page .tx-receipt-link{font-size:inherit;line-height:inherit;font-weight:inherit}
  /* The edit/delete modal has an action column: retain a usable scrollable table. */
  .tx-page .tx-modal-table .tx-ledger{min-width:560px;max-width:none}
}
.tx-page .tx-modal-table .tx-table-wrap{overflow-x:auto;max-width:100%}
@container(max-width:420px){
  .tx-page .tx-details .tx-table{font-size:8.5px;line-height:1.25}
  .tx-page .tx-details .tx-table th,.tx-page .tx-details .tx-table td{padding:3px 1px}
  .tx-page .tx-details .tx-table thead th{font-size:8.5px;line-height:1.2}
}
@media(max-width:767.98px){
  .tx-page .tx-details .card-body{padding:4px}
  .tx-page .tx-details .tx-panel{padding:3px}
  .tx-page .tx-details .tx-summary-title{font-size:13px;margin-bottom:5px!important}
  .tx-page .tx-details .tx-details-header{padding:8px;gap:6px}
  .tx-page .tx-details .tx-copy-tools{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) minmax(0,1.45fr) minmax(0,1fr);width:100%;margin-left:0;gap:4px}
  .tx-page .tx-details .tx-copy-status{grid-column:1/-1;overflow-wrap:anywhere}
  .tx-page .tx-details .tx-copy-btn{padding:4px 2px;min-width:0;min-height:28px;gap:3px;font-size:10px;line-height:1.2;white-space:normal}
  .tx-page .tx-details .tx-copy-btn svg{width:11px;height:11px;flex-shrink:0}
  .tx-page .tx-details .tx-copy-btn span{min-width:0;overflow-wrap:anywhere}
}
@media(max-width:575.98px){
  .tx-page>.container-fluid{padding-left:6px;padding-right:6px}
}
`}</style>
    
    <div className="tx-layout">
      <div className="tx-entry"><div className="card">
        <div className="card-header tx-entry-header">
          <h4 className="card-title mb-0">Transaction Entry</h4>
          <button type="button" className="tx-type-toggle" aria-expanded={typeExpanded} aria-controls="tx-type-panel"
            aria-label={`${typeExpanded ? 'Hide' : 'Show'} customer, executive or franchise selector; current: ${type}`}
            onClick={() => setTypeExpanded(prev => !prev)}>
            {type}<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m4 6 4 4 4-4" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        </div>
        <div className="card-body">
          <div id="tx-type-panel" hidden={!typeExpanded} className="mb-2">
            <label htmlFor="tx-type" className="form-label">Customer/Executive <span className="text-danger">*</span></label>
            <select id="tx-type" className="form-select form-select-sm" value={type} disabled={busy || receiptLoading}
              onChange={e => { resetSelection(e.target.value); setTypeExpanded(false); }}>
              <option>Customer</option><option>Executive</option><option>Franchise</option>
            </select>
          </div>
          <div className="mb-2 tx-party-field" aria-busy={masterLoading}>
            {masterLoading || !page ? <>
              <label className="form-label" htmlFor="tx-party-wait">Select {type} <span className="text-danger">*</span></label>
              <button id="tx-party-wait" type="button" className="tx-party-loading w-100 text-start" disabled>
                {masterLoading && <span className="spinner-border spinner-border-sm" aria-hidden="true" />}
                <span role="status">{masterLoading ? `Loading ${type.toLowerCase()}s...` : `Unable to load ${type.toLowerCase()} list`}</span>
                <svg className="tx-party-chevron" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m4 6 4 4 4-4" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </button>
              {error && !masterLoading && !page && <button type="button" className="btn btn-sm btn-outline-secondary mt-1" onClick={() => setMasterRefresh(n => n + 1)}>Retry</button>}
            </> : <PartySelect key={type} type={type} options={partyOptions}
              value={partyKey} disabled={busy || receiptLoading}
              onChange={value => { const key = text(value); if (!operation.current && !busy && !masterLoading && !receiptLoading && key !== partyKey) resetSelection(type, key); }} />}
          </div>
          {party && (customer || party.mobile) && <div className="tx-plot-mini mb-2" aria-label={customer ? 'Customer and plot details' : `${type} details`}>
            <div className="tx-plot-meta">
              {party.mobile && <span className="tx-party-mobile"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 18 18 0 0 1-7.8-2.8 18 18 0 0 1-5.5-5.5A18 18 0 0 1 3.7 5.8 2 2 0 0 1 5.7 3h3a2 2 0 0 1 2 1.7l.7 3a2 2 0 0 1-.6 2.1l-1.3 1.3a14 14 0 0 0 5.5 5.5l1.3-1.3a2 2 0 0 1 2.1-.6l3 .7a2 2 0 0 1 1.6 1.5Z"/></svg>{party.mobile}</span>}
              {customer && <span className="tx-party-plot">Plot: <strong>{party.plotLabel || text(plot.PLOT_NO) || '—'}</strong></span>}
            </div>
            {customer && detailLoading && <div className="text-muted mt-1" role="status">Loading plot details...</div>}
            {customer && !detailLoading && details.plot.length > 0 && <div className="tx-plot-project">
              <span><strong>{text(plot.PROJECT_DTL || plot.PROJECT_NAME) || '—'}</strong>{text(plot.COMPANY_DTL) && <> / <span className="text-danger fw-medium">{text(plot.COMPANY_DTL)}</span></>}</span>
              <strong className="tx-plot-commission" title="Commission percentage" aria-label={`Commission ${commission}%`}>{commission}%</strong>
            </div>}
          </div>}
        {canEdit ? <form ref={formRef} className="tx-form" autoComplete="off" onSubmit={submit}><fieldset disabled={locked || !ready}>
          <div className="row g-2">
            <Field label="Transaction Type" name="TRANSACTION_TYPE" half required><select {...selectBind('TRANSACTION_TYPE')} required><option value="">Select Type</option>{form.TRANSACTION_TYPE && !transactionTypes(customer).includes(form.TRANSACTION_TYPE) && <option value={form.TRANSACTION_TYPE}>{form.TRANSACTION_TYPE} (existing)</option>}{transactionTypes(customer).map(item => <option key={item}>{item}</option>)}</select></Field>
            <Field label="Transaction Date" name="TRAN_DATE" half required><DateInput name="TRAN_DATE" value={form.TRAN_DATE} onChange={value => changeField('TRAN_DATE', value)} /></Field>
            {customer && <>
              <Field label="Pay By" name="PAY_BY" half required><select {...selectBind('PAY_BY')} required>{form.PAY_BY && !paymentMethods.includes(form.PAY_BY) && <option>{form.PAY_BY}</option>}{paymentMethods.map(item => <option key={item} value={item}>{item === 'Bank' ? 'State Bank of India' : item}</option>)}</select></Field>
              <Field label="Pay By Date" name="CHEQUE_DATE" half required><DateInput name="CHEQUE_DATE" value={form.CHEQUE_DATE} onChange={value => changeField('CHEQUE_DATE', value)} /></Field>
              {form.PAY_BY !== 'Cash' && <>
                <Field label="Pay By Bank" name="CHQ_BANK" half><input {...bind('CHQ_BANK')} list="tx-banks" placeholder="Enter Pay By Bank" /><datalist id="tx-banks">{banks.map(bank => <option key={bank} value={bank} />)}</datalist></Field>
                <Field label={form.PAY_BY === 'Cheque' ? 'Cheque No.' : 'UTR Number'} name="UTR_NO" half required={form.PAY_BY === 'Cheque'}><input {...bind('UTR_NO')} required={form.PAY_BY === 'Cheque'} placeholder={form.PAY_BY === 'Cheque' ? 'Enter Cheque No.' : 'Enter UTR Number'} /></Field>
              </>}
            </>}
            <Field label={customer ? 'Paid Amount' : 'Amount'} name="PAY_AMOUNT" half={customer} required><input {...bind('PAY_AMOUNT')} type="number" min="0.01" step="0.01" required placeholder="Enter Amount" />{form.PAY_AMOUNT && <div className="text-danger fw-bold mt-1" style={{ fontSize: 10, overflowWrap: 'anywhere' }}>{amountWords(form.PAY_AMOUNT)}</div>}</Field>
            {customer && <><Field label="Receipt No." name="RECEIPT_NO" half required><input {...bind('RECEIPT_NO')} required placeholder="Enter Receipt No." /></Field><Field label={`Commission (${commission}%)`} name="COM_AMT" half><input id="tx-COM_AMT" className="form-control form-control-sm" value={money(commissionAmount)} readOnly /></Field></>}
            <Field label="Remark" name="REMARK" half={customer}><input {...bind('REMARK')} placeholder="Enter Remark" /></Field>
          </div>
          <button type="submit" className={`btn ${form.SRNO === '0' ? 'btn-primary' : 'btn-success'} btn-sm w-100 mt-2`} disabled={locked || !ready}>{busy ? 'Please Wait...' : form.SRNO === '0' ? 'Submit' : 'Update Transaction'}</button>
          {form.SRNO !== '0' && <button type="button" className="btn btn-light btn-sm w-100 mt-2" onClick={() => { setForm(freshForm(type)); setError(''); }}>Cancel Edit</button>}
        </fieldset></form> : <div className="alert alert-info mb-0">{canDelete ? 'You can view and delete transactions, but cannot add or update them.' : 'View Only Access — you cannot add, update or delete transactions.'}</div>}
      </div></div></div>
      <div className="tx-details"><div className="card"><div className="card-header tx-details-header"><div className="d-flex align-items-center gap-2"><h4 className="card-title mb-0">Transaction Details</h4><button type="button" className="btn btn-soft-primary btn-sm" title="Refresh transaction details" aria-label="Refresh transaction details" disabled={locked || detailLoading || !party} onClick={() => setRefresh(n => n + 1)}><i className="ri-refresh-line" aria-hidden="true" /></button></div><StatementTools rows={details.transactions} emi={details.emi} plot={plot} party={party} type={type} companyName={companyName} companyAddress={companyAddress} statementDetails={details.statementDetails} statementLogoUrl={details.statementLogoUrl} logoUrl={logoUrl} disabled={locked || !ready || !party} /></div><div className="card-body">
        {customer && <EmiSummary rows={details.emi} plot={plot} purchaseCode={party?.purchaseCode} loading={detailLoading} selected={!!party} />}
        <div className="tx-panel"><Ledger {...ledgerProps} />
          {(canEdit || canDelete) && ready && details.transactions.some(row => idValid(row.SRNO) && !isDebit(row)) && <div className="text-end mt-2"><button type="button" className="btn btn-success btn-sm" disabled={locked} onClick={() => setEditOpen(true)}><ActionIcon kind={canEdit ? "edit" : "delete"} /> <span>{canEdit ? 'Edit Transaction' : 'Manage Transactions'}</span></button></div>}
          {error && party && !ready && !detailLoading && !busy && <div className="text-end mt-2"><button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setRefresh(n => n + 1)}>Retry details</button></div>}
          {receiptLoading && <p className="text-muted mt-2 mb-0">Loading receipt...</p>}
        </div>
      </div></div></div>
    </div>
    {confirmation && <TransactionConfirm data={confirmation} onCancel={cancelConfirmation} onConfirm={() => saveConfirmed(confirmation)} />}
    {savedTransaction && <TransactionSavedDialog data={savedTransaction} onClose={() => setSavedTransaction(null)} onSendSms={sendSavedTransactionSms} />}
    {editOpen && <Modal title="Edit Transaction" onClose={closeEdit} large><div className="tx-modal-table"><Ledger {...ledgerProps} manage /></div></Modal>}
    <PaymentReceiptModal open={!!receiptRow} cpCode={cpCode} srno={receiptRow?.SRNO} onClose={closeReceipt} onLoadingChange={setReceiptLoading} statement={details.statementDetails} plot={plot} logoUrl={logoUrl || details.statementLogoUrl} companyName={companyName} companyAddress={companyAddress} assetBaseUrl={receiptAssetBaseUrl || details.statementLogoUrl} configuredQrUrl={receiptQrUrl} />
  </div></div>;
}
