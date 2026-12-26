import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useToastState } from '../utils/toastState.js';
import { FranchiseSheet, printFranchiseSheet } from './FranchiseReportSheet.jsx';
import { useNavigate } from 'react-router-dom';
import SearchableSelect from '../components/SearchableSelect.jsx';
import { getPagePermission } from '../services/pagePermission.js';
import { getFranchiseAgreementPreview, getFranchiseCustomerDetails, getFranchiseList, getFranchiseCustomerInfo, getFranchisePlotInfo } from '../services/sacchidanandApi.js';
import { amount, companyMetadata, copyReport, exportCsv, exportExcel, normalizeRow, normalizeRows, printReport, projectNameFromRows, sortReportRows, text } from './franchiseReportUtils.js';
import FranchiseReportToolbar from './FranchiseReportToolbar.jsx';
import ReportTableHeader from './ReportTableHeader.jsx';
import PageHeading from '../components/PageHeading.jsx';

export const menuId = 32;
const columns = [['SRNOXT', 'Sr/No'], ['BOOKING_DATE', 'Booking/Agreement Date'], ['NAME_DTL', 'Cust Name'], ['MOBILE_NO', 'Mobile No'], ['PLOT_NO', 'Plot No [Project Code]'], ['EXECTIVE', 'Executive']];
const label = key => text(key).replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, char => char.toUpperCase());
function DetailModal({ title, data, loading, error, onClose }) {
  return <><div className="modal-backdrop fade show" onClick={onClose} /><div className="modal show d-block" role="dialog" aria-modal="true" aria-label={title} onKeyDown={event => { if (event.key === 'Escape') onClose(); }}><div className="modal-dialog modal-dialog-centered modal-lg modal-dialog-scrollable"><div className="modal-content"><div className="modal-header bg-soft-info"><h5 className="modal-title">{title}</h5><button className="btn-close" type="button" aria-label="Close" onClick={onClose} /></div><div className="modal-body">{loading && <div className="text-center p-4" role="status"><span className="spinner-border spinner-border-sm me-2" />Loading details...</div>}{error && <div className="alert alert-danger">{error}</div>}{data && <div className="row g-2">{Object.entries(data).filter(([, value]) => value != null && text(value).trim()).map(([key, value]) => <div className="col-12 col-md-6" key={key}><div className="border rounded p-2 h-100"><div className="small text-muted">{label(key)}</div><div className="fw-medium text-break">{text(value)}</div></div></div>)}</div>}</div><div className="modal-footer"><button className="btn btn-secondary" type="button" onClick={onClose}>Close</button></div></div></div></div></>;
}
export default function FranchisecustomerdetailsPage({ companySelection, menuList = [] }) {
  const navigate = useNavigate(), cpCode = text(companySelection?.selected?.code), permission = getPagePermission(menuList, menuId), { canView } = permission, editPermission = getPagePermission(menuList, 14);
  const pageTitle = permission.name || 'Franchise Customer Details';
  const allowed = Boolean(cpCode && (cpCode === '0' || canView));
  const [options, setOptions] = useState([]), [branchCode, setBranchCode] = useState(''), [query, setQuery] = useState(''), [tableSearch, setTableSearch] = useState(''), [rows, setRows] = useState([]), [sort, setSort] = useState({ key: '', direction: '' });
  const [loadingList, setLoadingList] = useState(false), [loading, setLoading] = useState(false), [error, setError] = useToastState('', 'error'), [actionError, setActionError] = useToastState('', 'error'), [retry, setRetry] = useState(0), [exporting, setExporting] = useState(false);
  const [detail, setDetail] = useState(null), [agreementHtml, setAgreementHtml] = useState(''), [detailLoading, setDetailLoading] = useState(false), [detailError, setDetailError] = useToastState('', 'error');
  const request = useRef(0), active = useRef(null), sheetRef = useRef(null), meta = companyMetadata(companySelection);
  useEffect(() => {
    active.current?.abort(); setRows([]); setOptions([]); setBranchCode(''); setError(''); setLoading(false);
    if (!allowed) { setLoadingList(false); return; }
    const controller = new AbortController(); setLoadingList(true);
    getFranchiseList(cpCode, menuId, controller.signal).then(data => {
      if (controller.signal.aborted) return;
      if (!Array.isArray(data?.franchises)) throw new Error('Franchise list response is invalid.');
      setOptions(data.franchises.map(source => { const row = normalizeRow(source), value = text(row.BRANCH_CODE).trim(); return { value, label: text(row.USERDTL).trim() || value }; }).filter(option => option.value));
    }).catch(reason => { if (!controller.signal.aborted) setError(reason.message || 'Unable to load franchises.'); }).finally(() => { if (!controller.signal.aborted) setLoadingList(false); });
    return () => { controller.abort(); active.current?.abort(); request.current++; };
  }, [cpCode, allowed, retry]);
  const filteredRows = useMemo(() => {
    if (!tableSearch.trim()) return rows;
    const term = tableSearch.trim().toLowerCase();
    return rows.filter(row => Object.values(row).some(value => text(value).toLowerCase().includes(term)));
  }, [rows, tableSearch]);
  const sortedRows = useMemo(() => sortReportRows(filteredRows, sort.key, sort.direction), [filteredRows, sort]);
  const projectName = projectNameFromRows(rows);
  function toggleSort(key) { setSort(current => ({ key, direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc' })); }
  const headers = ['Sr/No', 'Booking/Agreement Date', 'Cust Name', 'Mobile No', 'Plot No [Project Code]', 'Executive', 'Agreement', 'Modify'];
  const records = sortedRows.map(row => [text(row.SRNOXT), text(row.BOOKING_DATE), text(row.NAME_DTL), text(row.MOBILE_NO), text(row.PLOT_NO), text(row.EXECTIVE), text(row.TTYPE), text(row.SRNO)]);
  async function searchReport(event) {
    event?.preventDefault(); if (!allowed || loading) return;
    if (!branchCode) { setError('Select Franchise.'); setRows([]); return; }
    active.current?.abort(); const controller = new AbortController(), id = ++request.current; active.current = controller;
    setLoading(true); setError(''); setActionError(''); setRows([]);
    try { const data = await getFranchiseCustomerDetails(cpCode, branchCode, query.trim(), controller.signal); if (controller.signal.aborted || id !== request.current) return; if (!Array.isArray(data?.rows)) throw new Error('Franchise customer rows were not returned by the API.'); setRows(normalizeRows(data.rows)); }
    catch (reason) { if (!controller.signal.aborted && id === request.current) setError(reason.message || 'Unable to load franchise customers.'); }
    finally { if (!controller.signal.aborted && id === request.current) setLoading(false); }
  }
  function reset() { request.current++; active.current?.abort(); setBranchCode(''); setQuery(''); setTableSearch(''); setRows([]); setError(''); setActionError(''); }
  async function openDetail(kind, row) {
    setDetail({ title: kind === 'customer' ? 'Customer Details' : kind === 'plot' ? 'Plot Details' : 'Agreement', data: null, html: '' }); setDetailError(''); setDetailLoading(true);
    try {
      if (kind === 'customer') { const data = await getFranchiseCustomerInfo(cpCode, branchCode, text(row.SRNO), text(row.CUST_CODE)); setDetail(current => ({ ...current, data: normalizeRow(data) })); }
      else if (kind === 'plot') { const data = await getFranchisePlotInfo(cpCode, branchCode, text(row.SRNO)); const plot = Array.isArray(data) ? data[0] : data; if (!plot) throw new Error('Plot details were not returned.'); setDetail(current => ({ ...current, data: normalizeRow(plot) })); }
      else { const html = await getFranchiseAgreementPreview(cpCode, branchCode, text(row.SRNO)); setDetail(current => ({ ...current, html })); }
    } catch (reason) { setDetailError(reason.message || 'Unable to load details.'); }
    finally { setDetailLoading(false); }
  }
  async function excel() { setExporting(true); setActionError(''); try { await exportExcel('Franchise Customer Details', [meta.name, meta.address, `Franchise: ${options.find(item => item.value === branchCode)?.label || ''}`], headers, records, 'franchise-customer-details.xlsx', projectName); } catch (reason) { setActionError(reason.message || 'Excel export failed.'); } finally { setExporting(false); } }
  async function copy() { try { await copyReport(headers, records, projectName); setActionError(''); } catch (reason) { setActionError(reason.message || 'Copy failed.'); } }
  function csv() { exportCsv('franchise-customer-details.csv', headers, records, projectName); }
  function print() { try { printFranchiseSheet(sheetRef.current, 'Franchise Customer Details'); setActionError(''); } catch (reason) { setActionError(reason.message); } }
  if (!allowed) return <div className="page-content"><div className="container-fluid"><div className="alert alert-warning">{!cpCode ? 'Select a company to view franchise customers.' : 'You do not have permission to view this page.'}</div></div></div>;
  return <div className="page-content"><div className="container-fluid"><PageHeading title={pageTitle} subtitle="Review franchise customers, plots and agreements."/><div className="card"><form className="card-body" onSubmit={searchReport}><div className="row g-3 align-items-end"><div className="col-lg-4"><SearchableSelect id="franchise-customer-branch" label="Select Franchise" options={options} value={branchCode} onChange={value => { setBranchCode(value); setRows([]); }} disabled={loadingList || loading} required /></div><div className="col-lg-4"><label className="form-label" htmlFor="franchise-customer-filter">Search By Name/Mobile</label><input id="franchise-customer-filter" className="form-control form-control-sm" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search By Name/Mobile" /></div><div className="col-lg-3 d-flex gap-2"><button className="btn btn-primary btn-sm flex-grow-1" type="submit" disabled={loading || loadingList || !branchCode}><i className="ri-search-line me-1" />{loading ? 'Loading...' : 'Search'}</button><button type="button" className="btn btn-soft-primary btn-sm" title="Reset" aria-label="Reset" onClick={reset}><i className="ri-refresh-line" /></button></div></div>{loadingList && <div className="text-muted mt-2" role="status">Loading franchises...</div>}</form></div>
    {error && <div className="alert alert-danger" role="alert">{error}<button type="button" className="btn btn-sm btn-outline-danger ms-2" onClick={() => setRetry(value => value + 1)}>Retry</button></div>}
    {loading && <div className="card"><div className="card-body text-center" role="status"><span className="spinner-border spinner-border-sm me-2" />Loading customers...</div></div>}
    {branchCode && !loading && !error && <div className="card"><FranchiseReportToolbar title="Franchise Customer Details" count={filteredRows.length} searchValue={tableSearch} onSearch={setTableSearch} searchLabel="Search franchise customers" placeholder="Search report..."><button className="btn btn-soft-secondary btn-sm" type="button" onClick={copy} disabled={!filteredRows.length}><i className="ri-file-copy-line me-1"/>Copy</button><button className="btn btn-soft-success btn-sm" type="button" onClick={excel} disabled={!filteredRows.length || exporting}><i className="ri-file-excel-2-line me-1"/>{exporting ? 'Exporting...' : 'Excel'}</button><button className="btn btn-soft-secondary btn-sm" type="button" onClick={csv} disabled={!filteredRows.length}><i className="ri-download-2-line me-1"/>Export CSV</button><button className="btn btn-soft-primary btn-sm" type="button" onClick={print} disabled={!filteredRows.length}><i className="ri-printer-line me-1"/>Print</button></FranchiseReportToolbar><div className="card-body">{actionError && <div className="alert alert-danger">{actionError}</div>}<div className="table-responsive"><div ref={sheetRef}><FranchiseSheet companyName={meta.name} companyAddress={meta.address} title="Franchise Customer Details" franchiseName={options.find(item => item.value === branchCode)?.label || ""} watermark={projectName || meta.name}><table className="fr-report-table"><thead className="table-primary"><tr>{headers.map((header, index) => index < 6 ? <ReportTableHeader key={header} label={header} sortKey={['SRNOXT', 'BOOKING_DATE', 'NAME_DTL', 'MOBILE_NO', 'PLOT_NO', 'EXECTIVE'][index]} sort={sort} onSort={toggleSort} /> : <th className="text-nowrap" key={header}>{header}</th>)}</tr></thead><tbody>{sortedRows.map((row, index) => <tr key={text(row.SRNO || index)}><td>{text(row.SRNOXT || index + 1)}</td><td>{text(row.BOOKING_DATE)}</td><td><div>{text(row.NAME_DTL)}</div><button className="btn btn-success btn-sm mt-1" type="button" onClick={() => openDetail('customer', row)}><i className="ri-user-3-line me-1"/>View Customer Details</button></td><td>{text(row.MOBILE_NO)}</td><td><div>{text(row.PLOT_NO)}</div><button className="btn btn-success btn-sm mt-1" type="button" onClick={() => openDetail('plot', row)}><i className="ri-map-pin-line me-1"/>View Plot Details</button></td><td>{text(row.EXECTIVE)}</td><td><button className="btn btn-primary btn-sm" type="button" onClick={() => openDetail('agreement', row)}><i className="ri-download-2-line me-1"/>Agreement</button></td><td>{cpCode !== '0' && editPermission.canView ? <button className="btn btn-primary btn-sm" type="button" onClick={() => { const transfer = { srno: text(row.SRNO), saleType: text(row.TTYPE) }; try { sessionStorage.setItem('customercreation-edit', JSON.stringify({ ...transfer, key: 'pending', savedAt: Date.now() })); } catch { } navigate('/customercreation', { state: transfer }); }}><i className="ri-pencil-fill me-1"/>Modify</button> : <span className="text-muted">View Only</span>}</td></tr>)}{!filteredRows.length && <tr><td colSpan={headers.length} className="text-center text-muted">{rows.length ? 'No matching records.' : 'No franchise customer records found.'}</td></tr>}</tbody></table></FranchiseSheet></div><div className="small text-muted">Showing {filteredRows.length} of {rows.length} records</div></div></div></div>}
    {detail && detail.title !== 'Agreement' && <DetailModal title={detail.title} data={detail.data} loading={detailLoading} error={detailError} onClose={() => setDetail(null)} />}
    {detail?.title === 'Agreement' && <><div className="modal-backdrop fade show" onClick={() => setDetail(null)} /><div className="modal show d-block" role="dialog" aria-modal="true" aria-label="Agreement"><div className="modal-dialog modal-dialog-centered modal-xl modal-dialog-scrollable"><div className="modal-content"><div className="modal-header bg-soft-info"><h5 className="modal-title">Agreement</h5><button className="btn-close" type="button" onClick={() => setDetail(null)} aria-label="Close" /></div><div className="modal-body">{detailLoading && <div className="text-center p-3" role="status">Loading agreement...</div>}{detailError && <div className="alert alert-danger">{detailError}</div>}{detail.html && <iframe title="Agreement document" sandbox="allow-same-origin" srcDoc={detail.html} style={{ width: '100%', minHeight: '70vh', border: 0 }} />}</div><div className="modal-footer"><button type="button" className="btn btn-secondary" onClick={() => setDetail(null)}>Close</button><button type="button" className="btn btn-primary" onClick={() => document.querySelector('iframe[title="Agreement document"]')?.contentWindow?.print()} disabled={!detail.html}><i className="ri-printer-line me-1"/>Print Agreement</button></div></div></div></div></>}
  </div></div>;
}
