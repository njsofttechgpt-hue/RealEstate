import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useToastState } from '../utils/toastState.js';
import SearchableSelect from '../components/SearchableSelect.jsx';
import { ReportDateField, displayReportDate, reportDateToIso, todayReportIso } from '../components/ReportDateField.jsx';
import { getPagePermission } from '../services/pagePermission.js';
import { getFranchiseList, getSaleFranchiseCommissionStatement } from '../services/sacchidanandApi.js';
import { companyMetadata, copyReport, exportCsv, projectNameFromRows, sortReportRows } from './franchiseReportUtils.js';
import FranchiseReportToolbar from './FranchiseReportToolbar.jsx';
import ReportTableHeader from './ReportTableHeader.jsx';
import PageHeading from '../components/PageHeading.jsx';

export const menuId = 29;
const title = 'Sale Franchise Commission';
const text = value => value == null ? '' : String(value);
const normalize = row => Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key.toUpperCase(), value]));
const money = value => Number(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const columns = [
  ['TDATE', 'DATE'], ['CUST_DETAILS', 'CUSTOMER NAME'], ['PLOT_DETAILS', 'PLOT NO.'],
  ['REC_NO', 'REC.NO.'], ['PERC', 'PER'], ['CR', 'PAID AMT.'], ['BV_AMT', 'BV AMT.'],
  ['PAY_AMT', 'AMOUNT'], ['TDS', 'TDS'], ['PROCC', 'OTH'], ['NET_AMT', 'NET TOTAL']
];
const amountKeys = columns.slice(5).map(([key]) => key);
const reportDate = value => {
  const str = text(value);
  return displayReportDate(/^\d{4}-\d{2}-\d{2}T/.test(str) ? str.slice(0, 10) : str);
};
const isAmount = value => value != null && text(value).trim() !== '' && Number.isFinite(Number(value));

export function franchiseOptions(rows) {
  if (!Array.isArray(rows)) throw new Error('Invalid franchise list response.');
  const options = new Map();
  for (const source of rows) {
    const row = normalize(source);
    const value = text(row.BRANCH_CODE).trim();
    if (value && value !== '0') options.set(value, { value, label: text(row.USERDTL).trim() || value });
  }
  return [...options.values()];
}

export function normalizeCommissionReport(data) {
  if (!Array.isArray(data?.franchiseDetails) || !Array.isArray(data?.rows) || !data?.totals)
    throw new Error('Invalid franchise commission API response.');
  const totals = normalize(data.totals);
  const rows = data.rows.map(normalize);
  if (amountKeys.some(key => !isAmount(totals[key])) ||
      rows.some(row => columns.some(([key]) => !(key in row)) || amountKeys.some(key => !isAmount(row[key]))) ||
      [data.advance, data.penalty, data.balance].some(value => !isAmount(value)))
    throw new Error('The commission report contains missing or invalid amounts.');
  return { ...data, totals, rows, franchise: normalize(data.franchiseDetails[0]) };
}

export default function SalefranchisecommissionPage({ companySelection, menuList = [] }) {
  const cpCode = text(companySelection?.selected?.code);
  const permission = getPagePermission(menuList, menuId);
  const { canView } = permission;
  const pageTitle = permission.name || title;
  const allowed = Boolean(cpCode && canView);
  const [options, setOptions] = useState([]);
  const [branchCode, setBranchCode] = useState('');
  const [fdate, setFdate] = useState(todayReportIso);
  const [tdate, setTdate] = useState(todayReportIso);
  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useToastState('', 'error');
  const [retry, setRetry] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useToastState('', 'error');
  const [report, setReport] = useState(null);
  const active = useRef(null);

  useEffect(() => {
    active.current?.abort();
    setReport(null); setBranchCode(''); setOptions([]); setError(''); setListError(''); setLoading(false);
    if (!allowed) { setListLoading(false); return; }
    const controller = new AbortController();
    setListLoading(true);
    getFranchiseList(cpCode, menuId, controller.signal)
      .then(data => { if (!controller.signal.aborted) setOptions(franchiseOptions(data.franchises)); })
      .catch(err => { if (!controller.signal.aborted) setListError(err.message || 'Unable to load franchises.'); })
      .finally(() => { if (!controller.signal.aborted) setListLoading(false); });
    return () => { controller.abort(); active.current?.abort(); };
  }, [cpCode, allowed, retry]);

  function reset() {
    active.current?.abort();
    setBranchCode(''); setFdate(todayReportIso()); setTdate(todayReportIso());
    setReport(null); setLoading(false); setError('');
  }

  async function search(event) {
    event.preventDefault();
    if (!allowed || loading || listLoading) return;
    setReport(null); setError('');
    const selected = options.find(item => item.value === branchCode);
    if (!selected) { setError('Please select branch/franchise.'); return; }
    const from = reportDateToIso(fdate), to = reportDateToIso(tdate);
    if (!from || !to || from > to) { setError('Enter valid From and To dates.'); return; }
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setLoading(true);
    try {
      const data = await getSaleFranchiseCommissionStatement(cpCode, branchCode, from, to, controller.signal);
      if (controller.signal.aborted) return;
      const next = normalizeCommissionReport(data);
      const company = companyMetadata(companySelection);
      setReport({ ...next, from, to, branchLabel: selected.label,
        companyName: company.name || text(next.companyName).trim(), companyAddress: company.address || text(next.companyAddress).trim() });
    } catch (err) {
      if (!controller.signal.aborted) setError(err.message || 'Unable to load commission statement.');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  if (!allowed) return <div className="page-content"><div className="container-fluid"><div className="alert alert-warning">
    {!cpCode ? 'Select a company to view Sale Franchise Commission.' : 'You do not have permission to view Sale Franchise Commission.'}
  </div></div></div>;

  return <div className="page-content"><div className="container-fluid">
    <PageHeading title={pageTitle} subtitle="Review franchise sales commission statements."/>
    <section className="card">
      <form className="card-body py-2" onSubmit={search}>
        <div className="row g-3 align-items-end">
          <div className="col-lg-4"><SearchableSelect id="sale-franchise-branch" label="Franchise/Branch" placeholder="Select Franchise/Branch" options={options} value={branchCode} onChange={setBranchCode} disabled={listLoading || loading} required /></div>
          <div className="col-6 col-lg-2"><ReportDateField label="From Date" value={fdate} onChange={setFdate} /></div>
          <div className="col-6 col-lg-2"><ReportDateField label="To Date" value={tdate} onChange={setTdate} /></div>
          <div className="col-lg-3 d-flex gap-2">
            <button type="submit" className="btn btn-primary btn-sm flex-grow-1" disabled={loading || listLoading || !!listError}><i className="ri-search-line me-1" />{loading ? 'Loading...' : 'Search'}</button>
            <button type="button" className="btn btn-soft-primary btn-sm" onClick={reset} aria-label="Reset" title="Reset"><i className="ri-refresh-line" /></button>
          </div>
        </div>
        {listLoading && <div className="text-muted mt-2" role="status">Loading franchises...</div>}
        {listError && <div className="alert alert-danger mt-3 mb-0" role="alert">{listError} <button type="button" className="btn btn-sm btn-outline-danger ms-2" onClick={() => setRetry(x => x + 1)}>Retry</button></div>}
        {!listLoading && !listError && !options.length && <div className="text-muted mt-2">No franchises available.</div>}
      </form>
    </section>
    {error && <div className="alert alert-danger" role="alert">{error}</div>}
    {loading && <div className="card"><div className="card-body text-center py-5" role="status"><span className="spinner-border text-primary" /><div className="mt-2">Loading franchise commission statement...</div></div></div>}
    {report && <CommissionReport report={report} />}
  </div></div>;
}

const reportCss = `
.franchise-sheet{position:relative;isolation:isolate;background:#fff;color:#222;font-size:12px}
.franchise-sheet .project-watermark{display:block;position:absolute;top:50%;left:50%;transform:translate(-50%,-50%) rotate(-30deg);font:bold clamp(24px,4vw,48px) Arial,sans-serif;color:rgba(64,81,137,.12);white-space:nowrap;pointer-events:none;z-index:0;max-width:95%;text-align:center}
.franchise-sheet table{position:relative;z-index:1;width:100%;border-collapse:collapse;margin:0 0 10px;background:transparent}
.franchise-sheet td,.franchise-sheet th{border:1px solid #999;padding:6px;vertical-align:middle;background-color:transparent}
.franchise-sheet .report-header{margin:0 0 5px;font-size:12px;line-height:1.2}
.franchise-sheet .report-header td{padding:2px 5px;border:1px solid #aaa;vertical-align:middle}
.franchise-sheet .report-header .company{font-size:20px;font-weight:700;text-align:center;line-height:1.1;margin:0;padding:0}
.franchise-sheet .report-header .address{font-size:12px;line-height:1.2;margin:0;padding:0;text-align:center}
.franchise-sheet .report-header .company-cell{padding:2px 5px}
.franchise-sheet .ledger td,.franchise-sheet .ledger th{padding:4px 5px}
.franchise-sheet .center{text-align:center}.franchise-sheet .num{text-align:right;white-space:nowrap}
.franchise-sheet .ledger thead,.franchise-sheet .total{font-weight:600}
.franchise-sheet .ledger th{white-space:nowrap;font-size:11px}
.franchise-sheet .balance{font-weight:bold}
.franchise-sheet .sign{display:flex;justify-content:space-between;margin-top:32px}
.franchise-sheet .address{white-space:pre-line}
@page{size:A4 landscape;margin:10mm}
@media print{
 body{margin:0;background:#fff}
 .franchise-sheet{font-size:10px;overflow:visible;isolation:auto;print-color-adjust:exact;-webkit-print-color-adjust:exact}
 .franchise-sheet .report-header .company{font-size:16px}
 .franchise-sheet .report-header .address{font-size:10px}
 .franchise-sheet .report-header{font-size:10px}
 .franchise-sheet .report-header td{padding:2px 5px}
 .franchise-sheet th,.franchise-sheet td{padding:3px;background:transparent!important}
 .franchise-sheet thead{display:table-header-group}
 .franchise-sheet tr{break-inside:avoid}
 .franchise-sheet .project-watermark{display:block!important;position:fixed;top:45%;left:50%;right:auto;width:max-content;max-width:90vw;text-align:center;font:bold 48px Arial,sans-serif;color:rgba(64,81,137,.16)!important;transform:translate(-50%,-50%) rotate(-30deg);z-index:0;pointer-events:none}
 .franchise-sheet table{position:relative;z-index:1;background:transparent!important}
}
`;
function saveFile(blob, name) {
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href; link.download = name;
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}
function CommissionReport({ report }) {
  const sheet = useRef(null);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState({ key: '', direction: '' });
  const [exporting, setExporting] = useState(false);
  const [actionError, setActionError] = useToastState('', 'error');
  const { franchise, rows, totals, advance, penalty, balance } = report;
  const name = text(franchise.MEMB_NAME) || report.branchLabel;
  const period = `${displayReportDate(report.from)} To ${displayReportDate(report.to)}`;
  // Keep exports and printed statements complete even when the screen is filtered.
  const filtered = useMemo(() => rows.filter(row => columns.some(([key]) => text(row[key]).toLowerCase().includes(query.trim().toLowerCase()))), [rows, query]);
  const sortedRows = useMemo(() => sortReportRows(filtered, sort.key, sort.direction), [filtered, sort]);
  const projectName = projectNameFromRows(rows);
  function toggleSort(key) { setSort(current => ({ key, direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc' })); }
  const address = text(report.companyAddress).replace(/<br\s*\/?\s*>/gi, '\n');
  const deductions = [['Advance', advance], ...(Number(penalty) > 0 ? [['Penalty', penalty]] : []), ['Balance', balance]];
  const cell = (row, key, index) => key === 'TDATE' ? reportDate(row[key]) : index >= 5 ? money(row[key]) : text(row[key]);

  function print() {
    setActionError('');
    const popup = window.open('', '_blank', 'width=1100,height=800');
    if (!popup) { setActionError('Allow pop-ups to print the statement.'); return; }
    // Clone rendered React markup (text is escaped); never inject database strings as HTML.
    const clone = sheet.current.cloneNode(true);
    clone.querySelectorAll('[data-print-only]').forEach(node => node.removeAttribute('hidden'));
    clone.querySelectorAll('[data-screen-only]').forEach(node => node.remove());
    popup.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${title}</title><style>${reportCss}</style></head><body>${clone.outerHTML}</body></html>`);
    popup.document.close();
    popup.focus();
    // Wait until the new window has laid out the report before invoking print.
    popup.requestAnimationFrame(() => popup.requestAnimationFrame(() => popup.print()));
  }

  async function excel() {
    setActionError(''); setExporting(true);
    try {
      const { default: ExcelJS } = await import('exceljs');
      const workbook = new ExcelJS.Workbook();
      const ws = workbook.addWorksheet('Franchise Commission');
      const merged = (value, bold = false) => {
        const row = ws.addRow([value]); ws.mergeCells(row.number, 1, row.number, 11);
        row.font = { bold }; row.alignment = { wrapText: true, vertical: 'middle' }; return row;
      };
      merged(`Project Name: ${projectName}`, true); merged(report.companyName || title, true); const addressRow = merged(address); addressRow.height = Math.max(16, address.split('\n').length * 16);
      merged(`Franchise Commission statement Date from ${period}`, true);
      merged(`Franchise Name: ${name}`); merged(`Contact No.: ${text(franchise.MOBILE_NO)}     Username: ${text(franchise.USERNAME)}`);
      const header = ws.addRow(columns.map(([, label]) => label));
      header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF405189' } };
      rows.forEach(row => ws.addRow(columns.map(([key], index) => index >= 5 ? Number(row[key]) : cell(row, key, index))));
      const total = ws.addRow(['Total', '', '', '', '', ...amountKeys.map(key => Number(totals[key]))]);
      ws.mergeCells(total.number, 1, total.number, 5); total.font = { bold: true };
      deductions.forEach(([label, amount]) => {
        const row = ws.addRow([label, '', '', '', '', '', '', '', '', '', Number(amount)]);
        ws.mergeCells(row.number, 1, row.number, 10); row.font = { bold: true };
      });
      merged(text(report.balanceWords)); merged('Paid by Bank/Cash');
      merged('Cheque No.: ____________   Cheque Date: _______________'); merged('Receiver Sign                                                     Authorized Sign');
      [15, 34, 24, 15, 10, 16, 16, 16, 14, 14, 16].forEach((width, i) => { ws.getColumn(i + 1).width = width; });
      for (let i = 6; i <= 11; i++) ws.getColumn(i).numFmt = '#,##0.00';
      ws.views = [{ state: 'frozen', ySplit: header.number }];
      ws.pageSetup = { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: `${header.number}:${header.number}` };
      ws.headerFooter.oddFooter = `&CProject Name: ${projectName.replace(/[&]/g, '&&')}`;
      saveFile(new Blob([await workbook.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `sale-franchise-commission-${report.from}-${report.to}.xlsx`);
    } catch (err) { setActionError(err.message || 'Excel export failed.'); }
    finally { setExporting(false); }
  }

  function renderRows(items) {
    return items.length ? items.map((row, index) => <tr key={index}>{columns.map(([key], i) => <td key={key} className={i >= 3 ? 'num' : ''} style={i === 10 ? { fontWeight: 'bold' } : undefined}>{cell(row, key, i)}</td>)}</tr>) : <tr><td className="center" colSpan={11}>No commission transactions found.</td></tr>;
  }
  const exportHeaders = columns.map(([, label]) => label);
  const filteredValues = sortedRows.map(row => columns.map(([key], index) => cell(row, key, index)));
  async function copy() { try { await copyReport(exportHeaders, filteredValues, projectName); setActionError(''); } catch (error) { setActionError(error.message || 'Copy failed.'); } }
  function csv() { exportCsv('sale-franchise-commission.csv', exportHeaders, filteredValues, projectName); }

  return <section className="card"><style>{reportCss}</style>
    <FranchiseReportToolbar title={title} count={filtered.length} searchValue={query} onSearch={setQuery}>
      <button type="button" className="btn btn-soft-secondary btn-sm" onClick={copy} disabled={!filtered.length}><i className="ri-file-copy-line me-1" aria-hidden="true"/>Copy</button>
      <button type="button" className="btn btn-soft-success btn-sm" disabled={exporting} onClick={excel}><i className="ri-file-excel-2-line me-1" aria-hidden="true"/>{exporting ? 'Exporting...' : 'Excel'}</button>
      <button type="button" className="btn btn-soft-secondary btn-sm" onClick={csv} disabled={!filtered.length}><i className="ri-download-2-line me-1" aria-hidden="true"/>Export CSV</button>
      <button type="button" className="btn btn-soft-primary btn-sm" onClick={print}><i className="ri-printer-line me-1" aria-hidden="true"/>Print</button>
    </FranchiseReportToolbar>
    <div className="card-body py-2">
    {actionError && <div className="alert alert-danger" role="alert">{actionError}</div>}
    {query.trim() && <p className="text-muted mb-2">Showing {filtered.length} of {rows.length} transactions. Totals, Excel and Print use the full report.</p>}
    <div className="table-responsive"><div className="franchise-sheet" ref={sheet}>
      <div className="project-watermark" aria-hidden="true">{projectName || report.companyName || title}</div>
      <table className="report-header"><tbody>
        <tr><td colSpan={2} className="company-cell">
          <div className="company">{report.companyName || title}</div>
          {address && <div className="address">{address}</div>}
        </td></tr>
        <tr><td colSpan={2} className="center"><strong>Franchise Commission statement Date from {period}</strong></td></tr>
        <tr><td colSpan={2}>Franchise Name: <strong>{name}</strong></td></tr>
        <tr><td style={{ width: '50%' }}>Contact No.: <strong>{text(franchise.MOBILE_NO)}</strong></td><td>Username: <strong>{text(franchise.USERNAME)}</strong></td></tr>
      </tbody></table>
      <table className="ledger">
        <thead><tr>{columns.map(([key, label]) => <ReportTableHeader key={key} label={label} sortKey={key} sort={sort} onSort={toggleSort} />)}</tr></thead>
        <tbody data-screen-only="true">{renderRows(sortedRows)}</tbody>
        <tbody hidden data-print-only="true">{renderRows(rows)}</tbody>
        <tbody>
          <tr className="total"><td colSpan={5} className="num">Total</td>{amountKeys.map(key => <td key={key} className="num">{money(totals[key])}</td>)}</tr>
          {deductions.map(([label, value]) => <tr key={label} className={label === 'Balance' ? 'balance' : ''}><td colSpan={5} className="num"><strong>{label}</strong></td><td colSpan={5} /><td className="num"><strong>{money(value)}</strong></td></tr>)}
          <tr><td colSpan={11}><div>{text(report.balanceWords)}</div><div>Paid by Bank/Cash</div><div>Cheque No.: ____________ Cheque Date: _______________</div><div className="sign"><span>Receiver Sign</span><span>Authorized Sign</span></div></td></tr>
        </tbody>
      </table>
    </div></div>
  </div></section>;
}
