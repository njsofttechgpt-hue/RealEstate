import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useToastState } from '../utils/toastState.js';
import { FranchiseSheet, printFranchiseSheet } from './FranchiseReportSheet.jsx';
import SearchableSelect from '../components/SearchableSelect.jsx';
import { getPagePermission } from '../services/pagePermission.js';
import { getFranchiseList, getFranchiseCustomerPlotReport } from '../services/sacchidanandApi.js';
import { franchiseOptions } from './salefranchisecommission.jsx';
import { amount, companyMetadata, copyReport, exportCsv, exportExcel, money, normalizeRow, normalizeRows, printReport, projectNameFromRows, sortReportRows, text } from './franchiseReportUtils.js';
import FranchiseReportToolbar from './FranchiseReportToolbar.jsx';
import ReportTableHeader from './ReportTableHeader.jsx';
import PageHeading from '../components/PageHeading.jsx';

export const menuId = 30;
const columns = [['TOKEN_DATE', 'Token Date'], ['CUST_DETAILS', 'Customer Name'], ['PLOT_NO', 'P/F No.'], ['AREA_SQ_FT', 'Area'], ['TOTAL_COST', 'Cost'], ['PERC', 'Per(%)'], ['PERC_AMT', 'Amt'], ['SQ_FT_RS', 'Sq.ft(Rs)'], ['REC_AMT', 'Rec.Amt.'], ['COMMISSION', 'Comm.'], ['BALANCE', 'Bal.']];
const displayDate = value => { const raw = text(value); const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})/); return match ? `${match[3]}/${match[2]}/${match[1]}` : raw; };
export default function Salefranchisecommission2Page({ companySelection, menuList = [] }) {
  const cpCode = text(companySelection?.selected?.code);
  const permission = getPagePermission(menuList, menuId);
  const { canView } = permission;
  const pageTitle = permission.name || 'Sale Franchise Commission 2';
  const allowed = Boolean(cpCode && canView);
  const [company, setCompany] = useState({});
  const [franchises, setFranchises] = useState([]), [branchCode, setBranchCode] = useState(''), [rows, setRows] = useState([]), [franchise, setFranchise] = useState({}), [tableSearch, setTableSearch] = useState(''), [sort, setSort] = useState({ key: '', direction: '' });
  const [loadingList, setLoadingList] = useState(false), [loading, setLoading] = useState(false), [error, setError] = useToastState('', 'error'), [actionError, setActionError] = useToastState('', 'error'), [retry, setRetry] = useState(0), [exporting, setExporting] = useState(false);
  const active = useRef(null), reportRef = useRef(0), sheetRef = useRef(null);
  useEffect(() => {
    active.current?.abort(); setFranchises([]); setBranchCode(''); setRows([]); setFranchise({}); setCompany({}); setError(''); setLoading(false);
    if (!allowed) { setLoadingList(false); return; }
    const controller = new AbortController(); setLoadingList(true);
    getFranchiseList(cpCode, menuId, controller.signal).then(data => {
      if (controller.signal.aborted) return;
      setFranchises(franchiseOptions(data?.franchises));
    }).catch(reason => { if (!controller.signal.aborted) setError(reason.message || 'Unable to load franchises.'); })
      .finally(() => { if (!controller.signal.aborted) setLoadingList(false); });
    return () => { controller.abort(); active.current?.abort(); reportRef.current++; };
  }, [cpCode, allowed, retry]);
  useEffect(() => {
    active.current?.abort(); setRows([]); setFranchise({}); setCompany({}); setActionError('');
    if (!allowed || !branchCode) { setLoading(false); return; }
    const controller = new AbortController(), id = ++reportRef.current; active.current = controller; setLoading(true); setError('');
    getFranchiseCustomerPlotReport(cpCode, branchCode, controller.signal).then(data => {
      if (controller.signal.aborted || id !== reportRef.current) return;
      if (!Array.isArray(data?.rows) || !Array.isArray(data?.franchiseDetails)) throw new Error('Franchise customer/plot report data is incomplete.');
      const reportRows = normalizeRows(data.rows);
      if (reportRows.some(row => columns.some(([key]) => !Object.prototype.hasOwnProperty.call(row, key)))) throw new Error('Report field mapping is invalid. Check API response and SQL columns.');
      setRows(reportRows); setFranchise(normalizeRow(data.franchiseDetails[0]));
      setCompany(normalizeRow(data.companyDetails?.[0]));
    }).catch(reason => { if (!controller.signal.aborted && id === reportRef.current) setError(reason.message || 'Unable to load franchise report.'); })
      .finally(() => { if (!controller.signal.aborted && id === reportRef.current) setLoading(false); });
    return () => controller.abort();
  }, [cpCode, branchCode, allowed]);
  const selected = franchises.find(option => option.value === branchCode);
  const fallback = companyMetadata(companySelection);
  const meta = { name: text(company.FULL_NAME || fallback.name), address: text(company.ADDRESS || fallback.address) };
  const headers = columns.map(([, label]) => label);
  const recordValues = rows.map(row => columns.map(([key]) => key === 'TOKEN_DATE' ? displayDate(row[key]) : ['AREA_SQ_FT', 'TOTAL_COST', 'PERC', 'PERC_AMT', 'SQ_FT_RS', 'REC_AMT', 'COMMISSION', 'BALANCE'].includes(key) ? money(row[key]) : text(row[key])));
  const totals = useMemo(() => Object.fromEntries(['REC_AMT', 'COMMISSION', 'BALANCE'].map(key => [key, rows.reduce((sum, row) => sum + amount(row[key]), 0)])), [rows]);
  const filteredRows = useMemo(() => { const term = tableSearch.trim().toLowerCase(); return term ? rows.filter(row => columns.some(([key]) => text(row[key]).toLowerCase().includes(term))) : rows; }, [rows, tableSearch]);
  const sortedRows = useMemo(() => sortReportRows(filteredRows, sort.key, sort.direction), [filteredRows, sort]);
  const filteredValues = sortedRows.map(row => columns.map(([key]) => key === 'TOKEN_DATE' ? displayDate(row[key]) : ['AREA_SQ_FT', 'TOTAL_COST', 'PERC', 'PERC_AMT', 'SQ_FT_RS', 'REC_AMT', 'COMMISSION', 'BALANCE'].includes(key) ? money(row[key]) : text(row[key])));
  const projectName = projectNameFromRows(rows);
  function toggleSort(key) { setSort(current => ({ key, direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc' })); }
  const reportRows = [...recordValues, ['Total', '', '', '', '', '', '', '', money(totals.REC_AMT), money(totals.COMMISSION), money(totals.BALANCE)]];
  async function excel() { setActionError(''); setExporting(true); try { await exportExcel('Franchise Customer Plot', [meta.name, meta.address, `Franchise Name: ${text(franchise.MEMB_NAME || selected?.label)}`, `Contact No.: ${(text(franchise.MOBILE_NO) || 'Not available')}    Username: ${(text(franchise.USERNAME) || 'Not available')}`], headers, reportRows, 'franchise-customer-plot-details.xlsx', projectName); } catch (reason) { setActionError(reason.message || 'Excel export failed.'); } finally { setExporting(false); } }
  function print() { try { printFranchiseSheet(sheetRef.current, 'Franchise Customer Plot Details'); setActionError(''); } catch (reason) { setActionError(reason.message); } }
  async function copy() { try { await copyReport(headers, [...filteredValues, ['Total', '', '', '', '', '', '', '', money(totals.REC_AMT), money(totals.COMMISSION), money(totals.BALANCE)]], projectName); setActionError(''); } catch (reason) { setActionError(reason.message || 'Copy failed.'); } }
  function csv() { exportCsv('franchise-customer-plot-details.csv', headers, [...filteredValues, ['Total', '', '', '', '', '', '', '', money(totals.REC_AMT), money(totals.COMMISSION), money(totals.BALANCE)]], projectName); }
  if (!allowed) return <div className="page-content"><div className="container-fluid"><div className="alert alert-warning">{!cpCode ? 'Select a company to view this report.' : 'You do not have permission to view this report.'}</div></div></div>;
  return <div className="page-content"><div className="container-fluid"><PageHeading title={pageTitle} subtitle="Review franchise customer plot commission details."/><div className="card"><div className="card-body"><div className="row g-3 justify-content-center"><div className="col-lg-5"><SearchableSelect id="franchise-plot-branch" label="Franchise/Branch" options={franchises} value={branchCode} onChange={setBranchCode} placeholder="Select Franchise/Branch" disabled={loadingList} required /></div></div>{loadingList && <div className="text-muted mt-2" role="status">Loading franchises...</div>}{error && <div className="alert alert-danger mt-3" role="alert">{error}<button type="button" className="btn btn-sm btn-outline-danger ms-2" onClick={() => setRetry(value => value + 1)}>Retry</button></div>}</div></div>
    {loading && <div className="card"><div className="card-body text-center" role="status"><span className="spinner-border spinner-border-sm me-2" />Loading franchise commission details...</div></div>}
    {branchCode && !loading && !error && <div className="card"><FranchiseReportToolbar title="Franchise Customer Plot Details" count={filteredRows.length} searchValue={tableSearch} onSearch={setTableSearch} searchLabel="Search franchise plot report"><button className="btn btn-soft-secondary btn-sm" type="button" onClick={copy} disabled={!filteredRows.length}><i className="ri-file-copy-line me-1"/>Copy</button><button className="btn btn-soft-success btn-sm" type="button" onClick={excel} disabled={!rows.length || exporting}><i className="ri-file-excel-2-line me-1"/>{exporting ? 'Exporting...' : 'Excel'}</button><button className="btn btn-soft-secondary btn-sm" type="button" onClick={csv} disabled={!filteredRows.length}><i className="ri-download-2-line me-1"/>Export CSV</button><button className="btn btn-soft-primary btn-sm" type="button" onClick={print} disabled={!rows.length}><i className="ri-printer-line me-1"/>Print</button></FranchiseReportToolbar><div className="card-body">{actionError && <div className="alert alert-danger">{actionError}</div>}<div ref={sheetRef}><FranchiseSheet companyName={meta.name} companyAddress={meta.address} title="Franchise Customer Plot Details" franchiseName={text(franchise.MEMB_NAME || selected?.label)} contact={text(franchise.MOBILE_NO)} username={text(franchise.USERNAME)} watermark={projectName || meta.name}><div className="table-responsive" style={{ maxHeight: 600 }}><table className="fr-report-table"><thead className="table-primary sticky-top"><tr><th colSpan={5}></th><th colSpan={3} className="text-center">Commission on Sale</th><th colSpan={3} className="text-center">Earn Commission</th></tr><tr>{columns.map(([key, label]) => <ReportTableHeader key={key} label={label} sortKey={key} sort={sort} onSort={toggleSort} />)}</tr></thead><tbody>{sortedRows.map((row, index) => <tr key={text(row.SRNO || index)}>{columns.map(([key]) => <td key={key} className={key === 'CUST_DETAILS' ? '' : 'text-nowrap'}>{key === 'TOKEN_DATE' ? displayDate(row[key]) : ['AREA_SQ_FT', 'TOTAL_COST', 'PERC', 'PERC_AMT', 'SQ_FT_RS', 'REC_AMT', 'COMMISSION', 'BALANCE'].includes(key) ? money(row[key]) : text(row[key])}</td>)}</tr>)}{!filteredRows.length && <tr><td colSpan={columns.length} className="text-center text-muted">{rows.length ? 'No matching records.' : 'No franchise customer records found.'}</td></tr>}</tbody>{rows.length > 0 && <tfoot className="table-light fw-bold"><tr><td colSpan={8} className="text-end">Total</td><td>{money(totals.REC_AMT)}</td><td>{money(totals.COMMISSION)}</td><td>{money(totals.BALANCE)}</td></tr></tfoot>}</table></div></FranchiseSheet></div></div></div>}
  </div></div>;
}
