import React, { useMemo, useState } from 'react';
import { useToastState } from '../utils/toastState.js';

const text = value => value == null ? '' : String(value);
const safeCell = value => /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(text(value)) ? `'${text(value)}` : text(value);
const escapeHtml = value => text(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
const cellValue = (column, row) => column.value ? column.value(row) : row?.[column.key];

export default function ReportTable({ title, rows = [], columns = [], rowKey = 'SRNO', loading = false, emptyText = 'No records found.', companyName = '' }) {
  const [search, setSearch] = useState('');
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState(null);
  const [exportError, setExportError] = useToastState('', 'error');
  const filtered = useMemo(() => {
    const terms = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let result = terms.length ? rows.filter(row => {
      const content = columns.map(column => text(cellValue(column, row))).join(' ').toLowerCase();
      return terms.every(term => content.includes(term));
    }) : rows;
    if (sort) {
      const column = columns[sort.index];
      result = [...result].sort((a, b) => sort.direction * text(cellValue(column, a)).localeCompare(text(cellValue(column, b)), 'en', { numeric: true, sensitivity: 'base' }));
    }
    return result;
  }, [rows, columns, search, sort]);
  const effectiveSize = pageSize === 0 ? Math.max(filtered.length, 1) : pageSize;
  const pageCount = Math.max(1, Math.ceil(filtered.length / effectiveSize));
  const currentPage = Math.min(page, pageCount);
  const start = (currentPage - 1) * effectiveSize;
  const visible = filtered.slice(start, start + effectiveSize);
  const exportRows = async kind => {
    const data = [...(companyName ? [...Array.from({ length: 3 }, () => [safeCell(companyName)]), [], [safeCell(title)]] : []), columns.map(column => column.label), ...filtered.map(row => columns.map(column => safeCell(cellValue(column, row))))];
    if (kind === 'Copy') {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard access is unavailable in this browser.');
      await navigator.clipboard.writeText(data.map(row => row.map(value => value.replace(/[\t\r\n]/g, ' ')).join('\t')).join('\n'));
      return;
    }
    if (kind === 'Excel') {
      const { default: ExcelJS } = await import('exceljs');
      const workbook = new ExcelJS.Workbook();
      const headerRowNumber = companyName ? 6 : 1;
      const sheet = workbook.addWorksheet('Report', { views: [{ state: 'frozen', ySplit: headerRowNumber }] });
      data.forEach(row => sheet.addRow(row));
      if (companyName) {
        [1, 2, 3, 5].forEach(rowNumber => sheet.mergeCells(rowNumber, 1, rowNumber, Math.max(columns.length, 1)));
        [1, 2, 3].forEach(rowNumber => { sheet.getRow(rowNumber).font = { color: { argb: 'FF6C757D' } }; sheet.getRow(rowNumber).alignment = { horizontal: 'center' }; });
        sheet.getRow(5).font = { bold: true, color: { argb: 'FF405189' } };
      }
      sheet.getRow(headerRowNumber).font = { bold: true, color: { argb: 'FFFFFFFF' } };
      sheet.getRow(headerRowNumber).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF405189' } };
      sheet.columns = columns.map((column, index) => ({ width: Math.min(42, Math.max(12, column.label.length + 2, ...data.slice(companyName ? 6 : 1, companyName ? 106 : 101).map(row => text(row[index]).length + 2))) }));
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([await workbook.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      link.download = `${title.replace(/[^\w-]+/g, '_')}.xlsx`;

      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      return;
    }
    if (kind === 'Print') {
      const printWindow = window.open('', '_blank');
      if (!printWindow) throw new Error('Allow pop-ups to print the report.');
      printWindow.opener = null;
      const htmlRow = (row, tag) => `<tr>${row.map(value => `<${tag}>${escapeHtml(value)}</${tag}>`).join('')}</tr>`;
      printWindow.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>@page{size:A4 landscape;margin:12mm}body{font:11px Arial;color:#222;position:relative}.watermark{position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:space-around;pointer-events:none;z-index:10;color:rgba(64,81,137,.12);font:700 34px Arial,sans-serif;letter-spacing:2px;text-align:center;overflow:hidden}.watermark span{display:block;max-width:100%;white-space:nowrap;transform:rotate(-30deg)}table{width:100%;border-collapse:collapse}th,td{border:1px solid #bbb;padding:5px;text-align:left}th{background:#eef1f5}thead{display:table-header-group}tr{break-inside:avoid}</style></head><body>${companyName ? `<div class="watermark" aria-hidden="true">${Array(3).fill(0).map(() => `<span>${escapeHtml(companyName)}</span>`).join('')}</div>` : ''}<h2>${escapeHtml(title)}</h2>${companyName ? `<h3>${escapeHtml(companyName)}</h3>` : ''}<p>Generated ${escapeHtml(new Date().toLocaleDateString('en-GB'))} · ${filtered.length} records</p><table><thead>${htmlRow(data[companyName ? 5 : 0], 'th')}</thead><tbody>${data.slice(companyName ? 6 : 1).map(row => htmlRow(row, 'td')).join('')}</tbody></table></body></html>`);
      printWindow.document.close(); printWindow.focus(); printWindow.print();
      return;
    }
    const output = data.map(row => row.map(value => `"${value.replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob(['\uFEFF', output], { type: 'text/csv;charset=utf-8' }));
    link.download = `${title.replace(/[^\w-]+/g, '_')}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  async function runExport(kind) {
    setExportError('');
    try { await exportRows(kind); }
    catch (error) { setExportError(error.message || 'Unable to export report.'); }
  }
  return <section className="card">
    <div className="card-header d-flex align-items-center flex-wrap gap-2">
      <h5 className="card-title mb-0 flex-grow-1">{title} <span className="text-muted fs-12 fw-normal">({filtered.length} records)</span>{companyName && <small className="d-block text-muted fw-normal mt-1">{companyName}</small>}</h5>
      <button type="button" className="btn btn-soft-secondary btn-sm" disabled={!filtered.length} onClick={() => runExport('Copy')}><i className="ri-file-copy-line me-1" aria-hidden="true"/>Copy</button>
      <button type="button" className="btn btn-soft-success btn-sm" disabled={!filtered.length} onClick={() => runExport('Excel')}><i className="ri-file-excel-2-line me-1" aria-hidden="true"/>Excel</button>
      <button type="button" className="btn btn-soft-secondary btn-sm" disabled={!filtered.length} onClick={() => runExport('Export CSV')}><i className="ri-file-download-line me-1" aria-hidden="true"/>CSV</button>
      <button type="button" className="btn btn-soft-primary btn-sm" disabled={!filtered.length} onClick={() => runExport('Print')}><i className="ri-printer-line me-1" aria-hidden="true"/>Print</button>
    </div>
    <div className="card-body">
      {exportError && <div className="alert alert-danger py-2" role="alert">{exportError}</div>}
      <div className="d-flex align-items-center justify-content-between flex-wrap gap-3 mb-3">
        <div className="d-flex align-items-center flex-wrap gap-3">
          <input type="search" className="form-control form-control-sm" style={{ width: 250, maxWidth: '100%' }} aria-label={`Search ${title}`} placeholder="Search table..." value={search} onChange={event => { setSearch(event.target.value); setPage(1); }}/>
          <div className="d-flex align-items-center gap-2"><label className="small text-muted text-nowrap mb-0" htmlFor={`${rowKey}-page-size`}>Rows per page</label><select id={`${rowKey}-page-size`} className="form-select form-select-sm w-auto" value={pageSize} onChange={event => { setPageSize(Number(event.target.value)); setPage(1); }}>{[10, 25, 50, 100, 0].map(size => <option key={size} value={size}>{size || 'All'}</option>)}</select></div>
        </div>
        <span className="small text-muted">Showing {filtered.length ? start + 1 : 0}–{Math.min(start + effectiveSize, filtered.length)} of {filtered.length}</span>
      </div>
      <div className="table-responsive"><table className="table table-sm table-bordered table-striped table-hover align-middle mb-0">
        <thead className="table-light"><tr>{columns.map((column, index) => <th key={column.label} scope="col" style={{ whiteSpace: 'nowrap' }}><button type="button" className="btn btn-link text-reset p-0 text-decoration-none fw-semibold" onClick={() => { setSort(old => ({ index, direction: old?.index === index ? -old.direction : 1 })); setPage(1); }}>{column.label} <i className={sort?.index === index ? (sort.direction > 0 ? 'ri-arrow-up-line' : 'ri-arrow-down-line') : 'ri-arrow-up-down-line'} aria-hidden="true"/></button></th>)}</tr></thead>
        <tbody>{visible.map((row, index) => <tr key={text(row?.[rowKey]) || `${start + index}`}>{columns.map(column => <td key={column.label}>{column.render ? column.render(row) : text(cellValue(column, row))}</td>)}</tr>)}
          {!visible.length && <tr><td colSpan={Math.max(columns.length, 1)} className="text-center text-muted py-4">{loading ? 'Loading records...' : search.trim() && rows.length ? 'No matching records found.' : emptyText}</td></tr>}
        </tbody>
      </table></div>
      <nav className="d-flex justify-content-end mt-3" aria-label={`${title} pages`}><ul className="pagination pagination-sm mb-0">
        <li className={`page-item${currentPage === 1 ? ' disabled' : ''}`}><button type="button" className="page-link" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Previous</button></li>
        {Array.from({ length: Math.min(pageCount, 5) }, (_, index) => Math.max(1, Math.min(pageCount - 4, currentPage - 2)) + index).map(number => <li key={number} className={`page-item${currentPage === number ? ' active' : ''}`}><button type="button" className="page-link" aria-current={currentPage === number ? 'page' : undefined} onClick={() => setPage(number)}>{number}</button></li>)}
        <li className={`page-item${currentPage === pageCount ? ' disabled' : ''}`}><button type="button" className="page-link" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>Next</button></li>
      </ul></nav>
    </div>
  </section>;
}
