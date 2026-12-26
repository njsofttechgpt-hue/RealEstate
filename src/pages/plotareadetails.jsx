import React, { useEffect, useMemo, useState } from 'react';
import { useToastState } from '../utils/toastState.js';
import { getPlotAreaDetails } from '../services/sacchidanandApi.js';
import { exportBranded } from './reportExports.js';
import PageHeading from '../components/PageHeading.jsx';

const text = value => value == null ? '' : String(value);
const normalize = row => Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key.toUpperCase(), value]));
const number = value => {
  const parsed = Number(text(value).replace(/,/g, '').trim());
  return Number.isFinite(parsed) ? parsed : 0;
};
const decimal = value => number(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const columns = [
  ['SRNOXT', 'Sr/No'], ['NAME', 'Project Name'], ['TOTAL_AREA', 'Total Area'],
  ['TOTAL_AREA_SOLD', 'Sold Area'], ['REM_AREA', 'Remaining Area'], ['ARERAGE_RATE_SQFT', 'Average Rate/Sq.Ft']
];

export default function PlotareadetailsPage({ companySelection }) {
  const cpCode = text(companySelection?.selected?.code).trim();
  const companyName = companySelection?.selected?.name || companySelection?.selected?.fullName || 'Selected Company';
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState({ key: 'SRNOXT', direction: 1 });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(100);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useToastState('', 'error');
  const [exporting, setExporting] = useState(false);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    if (!cpCode) {
      setRows([]);
      setLoading(false);
      return undefined;
    }
    const controller = new AbortController();
    setLoading(true);
    setError('');
    getPlotAreaDetails(cpCode, controller.signal)
      .then(result => {
        if (!controller.signal.aborted) {
          setRows(result.map(normalize));
          setPage(1);
        }
      })
      .catch(requestError => {
        if (!controller.signal.aborted) setError(requestError.message || 'Unable to load Plot Area Details.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [cpCode, refresh, setError]);

  const filteredRows = useMemo(() => {
    const terms = search.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    const matching = rows.filter(row => terms.every(term => columns.some(([key]) => {
      const value = key === 'NAME' || key === 'SRNOXT' ? text(row[key]) : decimal(row[key]);
      return value.toLocaleLowerCase().includes(term);
    })));
    const key = sort.key;
    return [...matching].sort((left, right) => {
      const comparison = ['SRNOXT', 'TOTAL_AREA', 'TOTAL_AREA_SOLD', 'REM_AREA', 'ARERAGE_RATE_SQFT'].includes(key)
        ? number(left[key]) - number(right[key])
        : text(left[key]).localeCompare(text(right[key]), 'en-IN', { numeric: true, sensitivity: 'base' });
      return comparison * sort.direction;
    });
  }, [rows, search, sort]);

  const pageCount = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visibleRows = filteredRows.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const totals = useMemo(() => {
    const values = visibleRows.reduce((sum, row) => ({
      area: sum.area + number(row.TOTAL_AREA),
      sold: sum.sold + number(row.TOTAL_AREA_SOLD),
      remaining: sum.remaining + number(row.REM_AREA),
      average: sum.average + number(row.ARERAGE_RATE_SQFT)
    }), { area: 0, sold: 0, remaining: 0, average: 0 });
    return { ...values, average: visibleRows.length ? values.average / visibleRows.length : 0 };
  }, [visibleRows]);
  const exportTotals = useMemo(() => {
    const summed = filteredRows.reduce((sum, row) => ({
      area: sum.area + number(row.TOTAL_AREA),
      sold: sum.sold + number(row.TOTAL_AREA_SOLD),
      remaining: sum.remaining + number(row.REM_AREA),
      average: sum.average + number(row.ARERAGE_RATE_SQFT)
    }), { area: 0, sold: 0, remaining: 0, average: 0 });
    return ['Total', '', summed.area, summed.sold, summed.remaining, filteredRows.length ? summed.average / filteredRows.length : 0];
  }, [filteredRows]);

  async function runExport(type) {
    if (!filteredRows.length || exporting) return;
    setError('');
    setExporting(true);
    try {
      const headers = columns.map(([, label]) => label);
      const records = filteredRows.map(row => columns.map(([key], index) => index < 2 ? text(row[key]) : number(row[key])));
      await exportBranded(type, {
        company: companyName,
        title: 'Plot Area Details',
        filters: `Table search: ${search.trim() ? 'Applied' : 'None'}`,
        headers,
        records,
        totals: exportTotals,
        numeric: [2, 3, 4, 5]
      });
    } catch (exportError) {
      setError(exportError.message || 'Unable to export Plot Area Details.');
    } finally {
      setExporting(false);
    }
  }

  return <div className="page-content plot-area-details"><div className="container-fluid">
    <style>{`.plot-area-details .card{border:1px solid var(--bs-border-color,#e9ebec);border-radius:6px}.plot-area-details .card-header{background:var(--vz-card-bg,var(--bs-body-bg,#fff));color:inherit;padding:12px 15px}.plot-area-details .card-title{font-size:15px;font-weight:600}.plot-area-details .table th,.plot-area-details .table td{font-size:13px;padding:8px 10px;vertical-align:middle}.plot-area-details .table th{white-space:nowrap}.plot-area-details .table-search{max-width:280px}.plot-area-details .pagination .page-link{min-width:32px;text-align:center}@media(max-width:767.98px){.plot-area-details .table-search{max-width:none}}`}</style>
    <PageHeading title="Plot Area Details" subtitle="Review plot area totals, sold area and remaining area." onRefresh={() => setRefresh(value => value + 1)} refreshing={loading}/>
    {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}
    {!cpCode && <div className="alert alert-warning py-2">Select a company to view Plot Area Details.</div>}
    <section className="card">
      <div className="card-header d-flex align-items-center justify-content-between flex-wrap gap-2">
        <h5 className="card-title mb-0"><i className="ri-map-2-line text-primary me-2" aria-hidden="true"/>Plot Area Details <span className="text-muted fs-13 fw-normal">({filteredRows.length} records)</span></h5>
        <div className="d-flex gap-2 flex-wrap">
          <button type="button" className="btn btn-soft-secondary btn-sm" onClick={() => runExport('Copy')} disabled={!filteredRows.length || exporting}><i className="ri-file-copy-line me-1" aria-hidden="true"/>Copy</button>
          <button type="button" className="btn btn-soft-primary btn-sm" onClick={() => runExport('Print')} disabled={!filteredRows.length || exporting}><i className="ri-printer-line me-1" aria-hidden="true"/>Print</button>
          <button type="button" className="btn btn-soft-secondary btn-sm" onClick={() => runExport('Export CSV')} disabled={!filteredRows.length || exporting}><i className="ri-download-line me-1" aria-hidden="true"/>Export CSV</button>
          <button type="button" className="btn btn-soft-success btn-sm" onClick={() => runExport('Excel')} disabled={!filteredRows.length || exporting}><i className="ri-file-excel-2-line me-1" aria-hidden="true"/>{exporting ? 'Exporting…' : 'Excel'}</button>
        </div>
      </div>
      <div className="card-body">
        <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3">
          <div className="d-flex align-items-center gap-2">
            <label className="small text-muted mb-0" htmlFor="plot-area-page-size">Show</label>
            <select id="plot-area-page-size" className="form-select form-select-sm w-auto" value={pageSize} onChange={event => { setPageSize(Number(event.target.value)); setPage(1); }}>
              {[25, 50, 100, 250].map(size => <option key={size} value={size}>{size}</option>)}
            </select>
            <span className="small text-muted">entries</span>
          </div>
          <div className="input-group input-group-sm plot-area-search table-search">
            <span className="input-group-text"><i className="ri-search-line" aria-hidden="true"/></span>
            <input className="form-control" type="search" aria-label="Search Plot Area Details" placeholder="Search..." value={search} onChange={event => { setSearch(event.target.value); setPage(1); }}/>
          </div>
        </div>
        <div className="table-responsive">
          <table className="table table-bordered table-striped table-hover align-middle mb-0">
            <thead><tr>{columns.map(([key, label], index) => <th key={key} className={index > 1 ? 'text-end' : ''} aria-sort={sort.key === key ? (sort.direction === 1 ? 'ascending' : 'descending') : 'none'}>
              <button type="button" className="btn btn-link text-reset p-0 fw-semibold text-decoration-none" onClick={() => { setSort(previous => ({ key, direction: previous.key === key ? -previous.direction : 1 })); setPage(1); }}>{label} <i className={sort.key === key ? (sort.direction === 1 ? 'ri-arrow-up-line' : 'ri-arrow-down-line') : 'ri-arrow-up-down-line'} aria-hidden="true"/></button>
            </th>)}</tr></thead>
            <tbody>
              {visibleRows.map((row, index) => <tr key={`${text(row.SRNOXT)}-${text(row.NAME)}-${index}`}>
                <td>{text(row.SRNOXT)}</td><td>{text(row.NAME)}</td>
                <td className="text-end">{decimal(row.TOTAL_AREA)}</td><td className="text-end">{decimal(row.TOTAL_AREA_SOLD)}</td>
                <td className="text-end">{decimal(row.REM_AREA)}</td><td className="text-end">{decimal(row.ARERAGE_RATE_SQFT)}</td>
              </tr>)}
              {!visibleRows.length && <tr><td colSpan={columns.length} className="text-center text-muted py-4">{loading ? 'Loading Plot Area Details…' : search.trim() ? 'No matching projects found.' : 'No Plot Area Details found.'}</td></tr>}
            </tbody>
            {visibleRows.length > 0 && <tfoot><tr className="text-danger fw-semibold"><th className="text-end" colSpan={2}>Total</th><th className="text-end">{decimal(totals.area)}</th><th className="text-end">{decimal(totals.sold)}</th><th className="text-end">{decimal(totals.remaining)}</th><th className="text-end">{decimal(totals.average)}</th></tr></tfoot>}
          </table>
        </div>
        <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mt-3">
          <small className="text-muted">Showing {filteredRows.length ? (currentPage - 1) * pageSize + 1 : 0} to {Math.min(currentPage * pageSize, filteredRows.length)} of {filteredRows.length} entries</small>
          <nav aria-label="Plot Area Details pages"><ul className="pagination pagination-sm mb-0">
            <li className={`page-item ${currentPage === 1 ? 'disabled' : ''}`}><button type="button" className="page-link" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Previous</button></li>
            <li className="page-item active"><span className="page-link">{currentPage}</span></li>
            <li className={`page-item ${currentPage === pageCount ? 'disabled' : ''}`}><button type="button" className="page-link" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>Next</button></li>
          </ul></nav>
        </div>
      </div>
    </section>
  </div></div>;
}
