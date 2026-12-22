import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getPagePermission } from '../services/pagePermission.js';
import { useToastState } from '../utils/toastState.js';
import {
  getTransactionDetails,
  getTransactionPageData,
  transferTransactions,
} from '../services/sacchidanandApi.js';

const idValid = value => positiveId(value);
export const menuId = 64;

const text = value => value == null ? '' : String(value);
const normalize = row => Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key.toUpperCase(), value]));
const rows = value => Array.isArray(value) ? value.map(normalize) : [];
const positiveId = value => /^\d+$/.test(text(value)) && !/^0+$/.test(text(value));
const numeric = value => {
  const amount = Number(text(value).replace(/,/g, ''));
  return Number.isFinite(amount) ? amount : 0;
};
const money = value => numeric(value).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const displayDate = value => {
  const date = text(value).trim();
  const iso = date.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) return `${iso[3].padStart(2, '0')}/${iso[2].padStart(2, '0')}/${iso[1]}`;
  const mvc = date.match(/^\/?Date\((\d+)(?:[+-]\d{4})?\)\/?$/);
  if (mvc) {
    const parsed = new Date(Number(mvc[1]));
    if (Number.isFinite(parsed.getTime())) return `${String(parsed.getUTCDate()).padStart(2, '0')}/${String(parsed.getUTCMonth() + 1).padStart(2, '0')}/${parsed.getUTCFullYear()}`;
  }
  return date;
};

function CustomerSelect({ id, label, options, value, disabled, exclude, onChange }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const root = useRef(null);
  const search = useRef(null);
  const selected = options.find(option => option.value === value);
  const filtered = options.filter(option => `${option.label} ${option.mobile} ${option.plot}`.toLowerCase().includes(query.trim().toLowerCase()));

  useEffect(() => {
    if (!open) return undefined;
    search.current?.focus();
    const closeOutside = event => {
      if (!root.current?.contains(event.target)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [open]);

  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  return <div ref={root} className="tt-select">
    <label className="form-label" htmlFor={id}>{label}<span className="text-danger">*</span></label>
    <button id={id} type="button" className="tt-select-trigger" disabled={disabled || !options.length}
      aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(current => !current)}>
      <span className={selected ? '' : 'text-muted'}>{selected?.label || (options.length ? 'Select Customer' : 'No customers found')}</span>
      <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m4 6 4 4 4-4" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button>
    {open && <div className="tt-select-popup" role="listbox" aria-label={label}>
      <div className="tt-select-search"><input ref={search} className="form-control form-control-sm" type="search" placeholder="Search customer, mobile or plot..." aria-label={`Search ${label}`} value={query} onChange={event => setQuery(event.target.value)} /></div>
      <div className="tt-select-options">
        {filtered.map(option => <button key={option.value} type="button" role="option" aria-selected={option.value === value}
          disabled={option.value !== value && option.value === exclude} className={`tt-select-option${option.value === value ? ' is-selected' : ''}`}
          onClick={() => { setOpen(false); setQuery(''); onChange(option.value); }}>
          <span className="tt-option-name">{option.label}</span>
          {(option.mobile || option.plot) && <span className="tt-option-meta">{option.mobile}{option.mobile && option.plot ? ' · ' : ''}{option.plot ? `Plot ${option.plot}` : ''}</span>}
        </button>)}
        {!filtered.length && <div className="text-muted p-2" role="status">No matching customers.</div>}
      </div>
    </div>}
  </div>;
}

function PlotDetails({ customer, plot, loading }) {
  const project = text(plot.PROJECT_DTL || plot.PROJECT_NAME);
  const company = text(plot.COMPANY_DTL);
  return <section className="tt-plot" aria-label="Plot Details">
    <h6>Plot Details</h6>
    <div className="table-responsive"><table className="table table-bordered mb-0">
      <tbody>
        <tr><th>Commission : <b>{money(plot.COMMISSION)}%</b></th><th>Plot No : <b>{text(plot.PLOT_NO || customer?.plot || '---')}</b></th></tr>
        <tr><th>Project <span className="text-danger">Company</span></th><td><b>{project || '---'}{company && <> <span className="text-danger">{company}</span></>}</b></td></tr>
      </tbody>
    </table></div>
    {loading && <div className="small text-muted mt-1" role="status">Loading plot details...</div>}
  </section>;
}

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
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
// Validate real calendar dates without relying on browser locale or Date.parse.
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
  const actionCount = manage ? Number(canEdit) + Number(canDelete) : 0;
  const baseCount = customer ? 8 : 7;
  const totals = rows.reduce((acc, row) => ({ dr: acc.dr + numeric(row.DR), cr: acc.cr + numeric(row.CR) }), { dr: 0, cr: 0 });
  return <div className="tx-table-wrap"><table ref={tableRef} className="table table-bordered table-hover align-middle tx-table tx-ledger mb-0">
    <colgroup>
      <col className="tx-col-sr" /><col className="tx-col-date" /><col className="tx-col-particular" />
      {customer && <col className="tx-col-receipt" />}<col className="tx-col-remark" />
      <col className="tx-col-money" /><col className="tx-col-money" /><col className="tx-col-balance" />
      {manage && canEdit && <col className="tx-col-action" />}{manage && canDelete && <col className="tx-col-action" />}
    </colgroup>
    <thead><tr><th>Sr.No.</th><th>Date</th><th>{customer ? 'Particular' : 'Transaction Type'}</th>{customer && <th>Rec.No.</th>}<th>Remark</th><th className="text-end">Debit</th><th className="text-end">Credit</th><th className="text-end">Balance</th>{manage && canEdit && <th>Edit</th>}{manage && canDelete && <th>Delete</th>}</tr></thead>
    <tbody>{rows.map((row, i) => {
      const validId = idValid(row.SRNO);
      const debit = isDebit(row);
      return <tr key={`${text(row.SRNO)}-${i}`}>
        <td data-label="Sr.No.">{text(row.SRNOXT ?? i + 1)}</td><td data-label="Date" className="tx-date">{displayDate(row.SHOW_DATE || row.BOOKING_DATE || row.TDATE)}</td>
        <td data-label={customer ? 'Particular' : 'Transaction Type'}>{text(customer ? row.REMARK ?? row.TRANS_TYPE : row.TTYPE ?? row.TRANS_TYPE)}</td>
        {customer && <td data-label="Receipt No.">{!manage && onReceipt && validId && text(row.RECEIPT_NO) ? <button type="button" className="btn btn-link p-0 tx-receipt-link" onClick={() => onReceipt(row)} disabled={busy}>{text(row.RECEIPT_NO)}</button> : text(row.RECEIPT_NO)}</td>}
        <td data-label="Remark">{text(customer ? row.NARRATION : row.REMARK)}</td>
        <td data-label="Debit" className="text-end tx-money">{money(row.DR)}</td><td data-label="Credit" className="text-end tx-money">{money(row.CR)}</td><td data-label="Balance" className="text-end tx-money">{money(row.BALANCE)}</td>
        {manage && canEdit && <td data-label="Edit" className="tx-action-cell" data-protected={debit ? "true" : undefined}>{!debit && <button type="button" className="btn btn-outline-warning btn-sm tx-action-btn" title="Edit transaction" aria-label={`Edit transaction ${text(row.SRNOXT ?? i + 1)}`} disabled={busy || !validId} onClick={() => onEdit(row)}><ActionIcon kind="edit" /><span>Edit</span></button>}</td>}
        {manage && canDelete && <td data-label="Delete" className="tx-action-cell" data-protected={debit ? "true" : undefined}>{!debit && <button type="button" className="btn btn-outline-danger btn-sm tx-action-btn" title="Delete transaction" aria-label={`Delete transaction ${text(row.SRNOXT ?? i + 1)}`} disabled={busy || !validId} onClick={() => onDelete(row)}><ActionIcon kind="delete" /><span>Delete</span></button>}</td>}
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

export default function TransferTransactionPage({ companySelection, menuList = [] }) {
  const cpCode = text(companySelection?.selected?.code ?? '0').trim() || '0';
  const companyName = text(companySelection?.selected?.name || companySelection?.selected?.label || 'Company');
  const permission = getPagePermission(menuList, menuId) || {};
  const [customers, setCustomers] = useState([]);
  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [fromDetails, setFromDetails] = useState({ plot: [], emi: [], transactions: [] });
  const [toDetails, setToDetails] = useState({ plot: [] });
  const [loadingCustomers, setLoadingCustomers] = useState(true);
  const [fromLoading, setFromLoading] = useState(false);
  const [toLoading, setToLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const transferDialog = useRef(null);
  const confirmationScope = useRef(null);
  const operation = useRef(false);
  const scope = useRef(cpCode); scope.current = cpCode;
  const [warning, setWarning] = useToastState('', 'warning');
  const [fromReady, setFromReady] = useState(false);
  const [toReady, setToReady] = useState(false);
  const [customerRefresh, setCustomerRefresh] = useState(0);
  const [detailRefresh, setDetailRefresh] = useState(0);
  const [error, setError] = useToastState('', 'error');
  const [notice, setNotice] = useToastState('', 'success');

  useEffect(() => {
    if (!/^\d+$/.test(cpCode)) setWarning('Invalid company code.');
    else if (!permission.canView) setWarning('You do not have permission to view Transaction Transfer.');
    else if (!permission.canEdit) setWarning('View-only access — you cannot transfer transactions.');
  }, [cpCode, permission.canView, permission.canEdit, setWarning]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setLoadingCustomers(true);
    setError('');
    setCustomers([]); setWarning(''); setNotice('');
    setFromId('');
    setToId('');
    Promise.resolve().then(() => getTransactionPageData(cpCode, controller.signal)).then(result => {
      if (!active) return;
      if (result?.success === false) throw new Error(result.message);
      const data = result?.data ?? result;
      if (!Array.isArray(data?.customers)) throw new Error('Customer list is unavailable.');
      setCustomers(data.customers.map(normalize));
    }).catch(reason => {
      if (active && reason?.name !== 'AbortError') setError(reason?.message || 'Unable to load customers.');
    }).finally(() => { if (active) setLoadingCustomers(false); });
    return () => { active = false; controller.abort(); };
  }, [cpCode, customerRefresh]);

  const options = useMemo(() => {
    const unique = new Map();
    customers.forEach(customer => {
      const value = text(customer.SRNO).trim();
      if (!positiveId(value)) return;
      const label = text(customer.CUST_DETAILS || customer.NAME_DTL || customer.CUST_NAME || customer.CUST_CODE).trim();
      if (!label) return;
      unique.set(value, {
        value,
        label,
        mobile: text(customer.MOBILE_NO || customer.MOBILE || customer.CONTACT_NO),
        plot: text(customer.PLOT_NO),
        source: customer,
      });
    });
    return [...unique.values()];
  }, [customers]);

  const fromCustomer = options.find(option => option.value === fromId);
  const toCustomer = options.find(option => option.value === toId);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setFromReady(false);
    setFromDetails({ plot: [], emi: [], transactions: [] });
    if (!fromId) { setFromLoading(false); return () => controller.abort(); }
    setFromLoading(true);
    getTransactionDetails(cpCode, 'Customer', fromId, controller.signal).then(result => {
      if (result?.success === false) throw new Error(result.message);
      const data = result?.data ?? result;
      if (!Array.isArray(data?.transactions) || !Array.isArray(data?.plot) || !data.plot.length) throw new Error('Source details unavailable.');
      if (active) { setFromDetails({ plot: rows(data.plot), emi: rows(data.emi), transactions: rows(data.transactions), statementDetails: normalize(Array.isArray(data.statementDetails) ? data.statementDetails[0] : data.statementDetails), statementLogoUrl: text(data.statementLogoUrl) }); setFromReady(true); }
    }).catch(reason => {
      if (active && reason?.name !== 'AbortError') setError(reason?.message || 'Unable to load source customer transactions.');
    }).finally(() => { if (active) setFromLoading(false); });
    return () => { active = false; controller.abort(); };
  }, [cpCode, fromId, detailRefresh]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setToReady(false);
    setToDetails({ plot: [] });
    if (!toId) { setToLoading(false); return () => controller.abort(); }
    setToLoading(true);
    getTransactionDetails(cpCode, 'Customer', toId, controller.signal).then(result => {
      if (result?.success === false) throw new Error(result.message);
      const data = result?.data ?? result;
      if (!Array.isArray(data?.plot) || !data.plot.length) throw new Error('Destination details unavailable.');
      if (active) { setToDetails({ plot: rows(data.plot) }); setToReady(true); }
    }).catch(reason => {
      if (active && reason?.name !== 'AbortError') setError(reason?.message || 'Unable to load destination customer details.');
    }).finally(() => { if (active) setToLoading(false); });
    return () => { active = false; controller.abort(); };
  }, [cpCode, toId, detailRefresh]);

  const transferSummary = useMemo(() => fromDetails.transactions.reduce((summary, row) => {
    const credit = numeric(row.CR);
    if (credit > 0) { summary.count += 1; summary.amount += credit; }
    return summary;
  }, { count: 0, amount: 0 }), [fromDetails.transactions]);

  async function submitTransfer(confirmed = false) {
    setError('');
    setNotice(''); setWarning('');
    if (!permission.canView || !permission.canEdit) {
      setError('You do not have permission to transfer transactions.');
      return;
    }
    if (!positiveId(fromId)) { setError('Please select the source customer.'); return; }
    if (!positiveId(toId)) { setError('Please select the customer to transfer to.'); return; }
    if (fromId === toId) { setError('Source and destination plots cannot be the same. Please select a different plot.'); return; }
    if (operation.current || busy || !fromReady || !toReady || fromLoading || toLoading) return;
    if (confirmed !== true) {
      confirmationScope.current = { cpCode, fromId, toId };
      transferDialog.current?.showModal();
      return;
    }
    const snapshot = confirmationScope.current;
    confirmationScope.current = null;
    transferDialog.current?.close();
    if (!snapshot || snapshot.cpCode !== cpCode || snapshot.fromId !== fromId || snapshot.toId !== toId || scope.current !== cpCode) return;
    operation.current = true;
    setBusy(true);
    try {
      const response = await transferTransactions(cpCode, fromId, toId);
      if (scope.current !== cpCode) return;
      const result = response?.data ?? response;
      if (response?.success === false || result?.success === false || (response?.success !== true && result?.success !== true)) throw new Error(response?.message || result?.message || 'Transfer success could not be confirmed. Verify the transaction before retrying.');
      setFromId(''); setToId(''); setFromReady(false); setToReady(false);
      setFromDetails({ plot: [], emi: [], transactions: [] }); setToDetails({ plot: [] });
      setNotice(response?.message || result?.message || 'Transactions transferred successfully.');
    } catch (reason) {
      if (scope.current === cpCode) setWarning(reason?.message || 'Unable to transfer transactions.');
    } finally {
      operation.current = false;
      setBusy(false);
    }
  }

  const fromPlot = fromDetails.plot[0] || {};
  const toPlot = toDetails.plot[0] || {};
  const canTransfer = Boolean(permission.canView && permission.canEdit && fromCustomer && toCustomer && fromId !== toId && !busy && !loadingCustomers && !fromLoading && !toLoading && fromReady && toReady);

  if (!/^\d+$/.test(cpCode) || !permission.canView) return null;

  return <div className="page-content tx-page tt-page"><div className="container-fluid">
    <dialog ref={transferDialog} className="tt-confirm-dialog" aria-labelledby="tt-confirm-title">
      <div className="tt-confirm-icon" aria-hidden="true">?</div>
      <h4 id="tt-confirm-title">Confirm Transaction Transfer</h4>
      <p>Are you sure you want to transfer these transactions?</p>
      <div className="tt-confirm-grid">{[{ title: 'Transfer From', customer: fromCustomer, plot: fromPlot }, { title: 'Transfer To', customer: toCustomer, plot: toPlot }].map(({ title, customer, plot }) => <section className="tt-confirm-section" key={title}>
        <h5>{title}</h5>
        <dl>{[['Customer', customer?.label || '---'], ['Plot No.', text(plot.PLOT_NO || customer?.plot || '---')], ['Project', text(plot.PROJECT_DTL || plot.PROJECT_NAME || '---')], ['Company', text(plot.COMPANY_DTL || companyName)], ['Commission', `${money(plot.COMMISSION)}%`]].map(([label, value]) => <React.Fragment key={label}><dt>{label}</dt><dd>{value}</dd></React.Fragment>)}</dl>
      </section>)}</div>
      <div className="tt-confirm-total"><span>Total Transactions: <strong>{transferSummary.count}</strong></span><span>Total Transfer Amount: <strong>₹ {money(transferSummary.amount)}</strong></span></div>
      <div className="tt-confirm-actions"><button type="button" className="btn btn-primary" disabled={busy} onClick={() => submitTransfer(true)}>Yes, Transfer</button><button type="button" className="btn btn-secondary" autoFocus onClick={() => { confirmationScope.current = null; transferDialog.current?.close(); }}>Cancel</button></div>
    </dialog>
    <style>{`
.tt-confirm-dialog{width:min(760px,calc(100vw - 24px));max-height:calc(100dvh - 24px);overflow:auto;border:0;border-radius:8px;padding:16px;background:var(--vz-card-bg,#fff);color:var(--vz-body-color,#343a40);box-shadow:0 12px 45px #0003}
.tt-confirm-dialog::backdrop{background:rgba(0,0,0,.42)}
.tt-confirm-dialog h4{font-size:18px;text-align:center;margin:6px 0 4px}
.tt-confirm-dialog>p{text-align:center;margin:0 0 10px;font-size:12px}
.tt-confirm-icon{width:36px;height:36px;border:2px solid #299cdb;border-radius:50%;color:#299cdb;font-size:24px;text-align:center;line-height:32px;margin:auto}
.tt-confirm-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.tt-confirm-section{min-width:0;border:1px solid #dce1e7;border-radius:5px;padding:9px;margin:0;text-align:left}
.tt-confirm-section h5{font-size:14px;color:#405189;border-bottom:1px solid #dce1e7;padding-bottom:5px;margin:0 0 6px}
.tt-confirm-section dl{display:grid;grid-template-columns:76px minmax(0,1fr);gap:3px 6px;margin:0;font-size:12px;line-height:1.35}
.tt-confirm-section dt{font-weight:500}.tt-confirm-section dd{margin:0;overflow-wrap:anywhere;font-weight:600}
.tt-confirm-total{display:flex;flex-wrap:wrap;gap:4px 12px;justify-content:space-between;padding:7px 10px;margin-top:10px;background:rgba(64,81,137,.09);border-radius:5px;font-size:12px}
.tt-confirm-actions{display:flex;justify-content:center;gap:8px;margin-top:10px}.tt-confirm-actions .btn{font-size:12px;padding:6px 14px}
@media(max-width:520px){.tt-confirm-grid{grid-template-columns:1fr;gap:6px}.tt-confirm-dialog{padding:10px}.tt-confirm-section{padding:6px}.tt-confirm-section dl{font-size:11px;gap:2px 5px}}
@media(max-height:480px){.tt-confirm-icon{display:none}.tt-confirm-dialog{padding:8px}.tt-confirm-actions{margin-top:6px}}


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
.tx-page .tx-modal-table .tx-action-btn{display:inline-flex;align-items:center;justify-content:center;gap:3px;white-space:nowrap;flex-wrap:wrap}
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
.tx-page .tx-table .tx-col-action{width:7%}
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

/* Very narrow panels use labelled records instead of hiding columns or scrolling sideways. */
@container(max-width:620px){
  .tx-page .tx-ledger,.tx-page .tx-emi,.tx-page .tx-ledger tbody,.tx-page .tx-emi tbody,.tx-page .tx-ledger tfoot{display:block;width:100%}
  .tx-page .tx-ledger colgroup,.tx-page .tx-emi colgroup{display:none}
  .tx-page .tx-ledger thead,.tx-page .tx-emi thead{position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
  .tx-page .tx-ledger tr,.tx-page .tx-emi tr{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));border:1px solid var(--bs-border-color,#cbd5e1);margin-bottom:5px}
  .tx-page .tx-ledger td,.tx-page .tx-emi td{display:block;width:auto;text-align:left!important;padding:5px 6px}
  .tx-page .tx-ledger td[data-label]::before,.tx-page .tx-emi td[data-label]::before{content:attr(data-label);display:block;font-weight:600;font-size:10px;color:var(--bs-secondary-color,#64748b);margin-bottom:2px}
  .tx-page .tx-ledger td[data-label=Particular],.tx-page .tx-ledger td[data-label=Remark],.tx-page .tx-ledger td[data-label="Receipt No."],.tx-page .tx-table .tx-empty,.tx-page .tx-ledger .tx-total-label{grid-column:1/-1}
  .tx-page .tx-ledger .tx-total-spacer,.tx-page .tx-ledger .tx-action-cell[data-protected=true]{display:none}
}

.tt-page .tt-select{position:relative;margin-bottom:8px}.tt-page .tt-select .form-label{display:block;margin-bottom:4px;font-size:12px}.tt-page .tt-select-trigger{display:flex;align-items:center;justify-content:space-between;gap:7px;width:100%;min-height:31px;padding:4px 8px;font-size:12px;text-align:left;border:1px solid var(--bs-border-color,#cbd5e1);border-radius:4px;background:var(--bs-body-bg,#fff);color:var(--bs-body-color)}.tt-page .tt-select-trigger svg{flex:none}.tt-page .tt-select-trigger:disabled{opacity:.65}.tt-page .tt-select-popup{position:absolute;z-index:1050;top:100%;left:0;right:0;background:var(--bs-body-bg,#fff);border:1px solid var(--bs-border-color,#cbd5e1);border-radius:5px;box-shadow:0 5px 16px #0002}.tt-page .tt-select-search{padding:6px}.tt-page .tt-select-options{max-height:260px;overflow:auto}.tt-page .tt-select-option{display:block;width:100%;padding:7px 8px;border:0;border-bottom:1px solid var(--bs-border-color,#eee);background:transparent;color:var(--bs-body-color);text-align:left}.tt-page .tt-select-option:hover,.tt-page .tt-select-option.is-selected{background:var(--bs-tertiary-bg,#f1f3f5)}.tt-page .tt-select-option:disabled{opacity:.5}.tt-page .tt-option-name,.tt-page .tt-option-meta{display:block;overflow-wrap:anywhere}.tt-page .tt-option-meta{font-size:10.5px;color:var(--bs-secondary-color,#64748b)}.tt-page .tt-plot{margin:8px 0}.tt-page .tt-plot h6{font-size:12px;margin-bottom:5px}.tt-page .tt-plot .table{font-size:11.5px}.tt-page .tt-plot .table th,.tt-page .tt-plot .table td{width:50%;padding:5px;overflow-wrap:anywhere}.tt-page .tt-divider{margin:10px 0}
`}</style>
    {error && !loadingCustomers && <button type="button" className="btn btn-link btn-sm px-0 mb-2" onClick={() => customers.length ? setDetailRefresh(value => value + 1) : setCustomerRefresh(value => value + 1)}>Retry loading transaction data</button>}
    <div className="tx-layout">
      <div className="tx-entry"><div className="card">
        <div className="card-header"><h4 className="card-title">Transaction Transfer</h4></div>
        <div className="card-body">
          {loadingCustomers && <div className="text-muted mb-3" role="status"><span className="spinner-border spinner-border-sm me-2" />Loading customers...</div>}
          <CustomerSelect id="tt-source" label="Select Customer" options={options} value={fromId} disabled={busy || loadingCustomers} exclude={toId} onChange={value => { setFromReady(false); setFromId(value); setError(''); setNotice(''); setWarning(''); }} />
          <PlotDetails customer={fromCustomer} plot={fromPlot} loading={fromLoading} />
          <hr className="tt-divider" />
          <CustomerSelect id="tt-destination" label="Transfer To Customer" options={options} value={toId} disabled={busy || loadingCustomers} exclude={fromId} onChange={value => { setToReady(false); setToId(value); setError(''); setNotice(''); setWarning(''); }} />
          <PlotDetails customer={toCustomer} plot={toPlot} loading={toLoading} />
          <button type="button" className="btn btn-primary btn-sm w-100 mt-2" disabled={!canTransfer} onClick={() => submitTransfer()}>
            {busy ? <>Please Wait... <span className="spinner-border spinner-border-sm ms-1" aria-hidden="true" /></> : 'Transfer'}
          </button>
        </div>
      </div></div>
      <div className="tx-details"><div className="card"><div className="card-header tx-details-header"><h4 className="card-title mb-0">Transaction Details</h4><StatementTools rows={fromDetails.transactions} emi={fromDetails.emi} plot={fromPlot} party={fromCustomer ? { ...fromCustomer, name: fromCustomer.label, plotLabel: fromCustomer.plot } : null} type="Customer" companyName={cpCode === '0' ? import.meta.env.VITE_PROJECT_NAME : companyName} companyAddress="" statementDetails={fromDetails.statementDetails || {}} statementLogoUrl={fromDetails.statementLogoUrl} disabled={busy || !fromReady || !fromCustomer} /></div><div className="card-body">
        <EmiSummary rows={fromDetails.emi} plot={fromPlot} purchaseCode={fromCustomer?.source?.PURCHASE_CODE} loading={fromLoading} selected={Boolean(fromCustomer)} />
        <div className="tx-panel"><Ledger rows={fromDetails.transactions} customer loading={fromLoading} selected={Boolean(fromCustomer)} busy={busy} /></div>
      </div></div></div>
    </div>
  </div></div>;
}
