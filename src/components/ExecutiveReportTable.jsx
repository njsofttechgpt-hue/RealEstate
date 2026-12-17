import React, { useMemo, useState } from 'react';

const text = value => value == null ? '' : String(value);
const number = value => Number(text(value).replace(/[₹,\s]/g, '')) || 0;
const money = value => number(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const esc = value => text(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const display = (row, column) => column.format === 'money' ? money(row[column.key]) : column.format === 'date' ? text(row[column.key]).replace(/^(\d{4})-(\d{2})-(\d{2}).*$/, '$3/$2/$1') : text(row[column.key]);
const download = (blob, filename) => { const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = filename; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); };

export default function ExecutiveReportTable({ title, company, address, subtitle, columns, rows, loading = false, error = '', emptyText = 'No records found.', summary, totals = null, searchEnabled = true }) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState(null);
  const filtered = useMemo(() => {
    let result = rows || [];
    const q = query.trim().toLowerCase();
    if (q) result = result.filter(row => columns.some(column => text(row[column.key]).toLowerCase().includes(q)));
    if (sort) result = [...result].sort((a, b) => {
      const column = columns.find(item => item.key === sort.key);
      if (!column) return 0;
      const compare = column.format === 'money' ? number(a[column.key]) - number(b[column.key]) : text(a[column.key]).localeCompare(text(b[column.key]), undefined, { numeric: true, sensitivity: 'base' });
      return compare * sort.direction;
    });
    return result;
  }, [rows, columns, query, sort]);
  const exportRows = [columns.map(column => column.label), ...filtered.map(row => columns.map(column => display(row, column)))];
  if (totals) exportRows.push(columns.map((column, index) => index === 0 ? 'Total' : totals[column.key] == null ? '' : money(totals[column.key])));

  async function copy() {
    await navigator.clipboard.writeText(exportRows.map(row => row.join('\t')).join('\n'));
  }
  function csv() {
    download(new Blob(['\ufeff' + exportRows.map(row => row.map(value => `"${text(value).replace(/"/g, '""')}"`).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }), `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`);
  }
  async function excel() {
    const { default: ExcelJS } = await import('exceljs');
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet(title.slice(0, 31));
    sheet.addRow([company || title]);
    if (address) sheet.addRow([address]);
    if (subtitle) sheet.addRow([subtitle]);
    sheet.addRows(exportRows);
    const header = (company ? 1 : 0) + (address ? 1 : 0) + (subtitle ? 1 : 0) + 1;
    sheet.getRow(header).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    sheet.getRow(header).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF405189' } };
    columns.forEach((column, index) => { sheet.getColumn(index + 1).width = Math.max(14, Math.min(42, column.label.length + 10)); sheet.getColumn(index + 1).alignment = { wrapText: true }; if (column.format === 'money') sheet.getColumn(index + 1).numFmt = '#,##0.00'; });
    download(new Blob([await workbook.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.xlsx`);
  }
  function print() {
    const win = window.open('', '_blank');
    if (!win) throw new Error('Allow pop-ups to print this report.');
    win.opener = null;
    win.document.write(`<!doctype html><html><head><title>${esc(title)}</title><style>@page{size:A4 landscape;margin:10mm}body{font:11px Arial;color:#222}h2,p{text-align:center;margin:4px}table{width:100%;border-collapse:collapse;margin-top:12px}th,td{border:1px solid #888;padding:5px;text-align:left}th{background:#e8edf3}tfoot{font-weight:bold}tr{break-inside:avoid}</style></head><body><h2>${esc(company || title)}</h2>${address ? `<p>${esc(address)}</p>` : ''}<p>${esc(subtitle || '')}</p><table><thead><tr>${columns.map(column => `<th>${esc(column.label)}</th>`).join('')}</tr></thead><tbody>${filtered.map(row => `<tr>${columns.map(column => `<td>${esc(display(row, column))}</td>`).join('')}</tr>`).join('')}</tbody>${totals ? `<tfoot><tr>${columns.map((column, index) => `<td>${index === 0 ? 'Total' : totals[column.key] == null ? '' : money(totals[column.key])}</td>`).join('')}</tr></tfoot>` : ''}</table></body></html>`);
    win.document.close(); win.focus(); win.print();
  }

  return <section className="card">
    <div className="card-body">
      {company && <div className="text-center border rounded p-2 mb-3"><h5 className="mb-1">{company}</h5>{address && <div className="small fw-semibold">{address}</div>}{subtitle && <div className="small text-muted mt-1">{subtitle}</div>}</div>}
      {summary}
      <div className="d-flex align-items-center gap-2 flex-wrap mb-3">
        {searchEnabled && <input className="form-control form-control-sm" style={{ maxWidth: 280 }} aria-label="Search report" placeholder="Search report..." value={query} onChange={event => setQuery(event.target.value)}/>}
        <div className="ms-auto d-flex gap-1 flex-wrap">
          <button type="button" className="btn btn-outline-secondary btn-sm" disabled={loading || !rows?.length} onClick={() => copy().catch(error => window.alert(error.message))}><i className="ri-file-copy-line me-1"/>Copy</button>
          <button type="button" className="btn btn-outline-secondary btn-sm" disabled={loading || !rows?.length} onClick={() => excel().catch(error => window.alert(error.message))}><i className="ri-file-excel-2-line me-1"/>Excel</button>
          <button type="button" className="btn btn-outline-secondary btn-sm" disabled={loading || !rows?.length} onClick={csv}><i className="ri-download-2-line me-1"/>CSV</button>
          <button type="button" className="btn btn-outline-secondary btn-sm" disabled={loading || !rows?.length} onClick={() => { try { print(); } catch (error) { window.alert(error.message); } }}><i className="ri-printer-line me-1"/>Print</button>
        </div>
      </div>
      {error && <div className="alert alert-danger">{error}</div>}
      {loading ? <div className="text-center py-5"><span className="spinner-border text-primary"/><div className="mt-2">Loading report...</div></div> : <div className="table-responsive"><table className="table table-sm table-bordered table-striped align-middle mb-0"><thead className="table-light"><tr>{columns.map(column => <th key={column.key} className="text-nowrap"><button type="button" className="btn btn-link btn-sm p-0 text-reset text-decoration-none fw-semibold" onClick={() => setSort(current => ({ key: column.key, direction: current?.key === column.key ? -current.direction : 1 }))}>{column.label} <i className="ri-arrow-up-down-line"/></button></th>)}</tr></thead><tbody>{filtered.length ? filtered.map((row, index) => <tr key={row.SRNO ?? row.MEMB_CODE ?? index}>{columns.map(column => <td key={column.key} className={column.format === 'money' ? 'text-end text-nowrap' : ''}>{display(row, column)}</td>)}</tr>) : <tr><td colSpan={columns.length} className="text-center text-muted py-4">{emptyText}</td></tr>}</tbody>{totals && <tfoot><tr>{columns.map((column, index) => <td key={column.key} className={index > 0 ? 'text-end' : ''}>{index === 0 ? 'Total' : totals[column.key] == null ? '' : money(totals[column.key])}</td>)}</tr></tfoot>}</table></div>}
    </div>
  </section>;
}
