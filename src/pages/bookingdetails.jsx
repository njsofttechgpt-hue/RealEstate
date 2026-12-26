import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useToastState } from '../utils/toastState.js';
import ExcelJS from 'exceljs';
import { getBookingDetails, approveBooking } from '../services/sacchidanandApi.js';
import { getPagePermission } from '../services/pagePermission.js';
import { confirmAction, showLoadingAlert } from '../utils/confirmation.js';
import PageHeading from '../components/PageHeading.jsx';

export const menuId = 50;
const text = value => value == null ? '' : String(value);
const normalize = row => Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key.toUpperCase(), value]));
const safeCell = value => {
  const raw = text(value);
  return /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(raw) ? `'${raw}` : raw;
};
const dateValue = value => {
  const raw = text(value).trim();
  const iso = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  const local = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (iso) return Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
  if (local) return Date.UTC(Number(local[3]), Number(local[2]) - 1, Number(local[1]));
  return NaN;
};
const detailFields = [
  ['TBookingDate', 'Booking Date'], ['Name', 'Name'], ['Address', 'Address'], ['AadharNo', 'Aadhar No'], ['PanNo', 'Pan No'],
  ['WhatsaapNo', 'WhatsApp No'], ['ContactNo', 'Contact No'], ['Email', 'Email'], ['Age', 'Age'], ['RefContactNo', 'Reference Contact No'],
  ['ShopNo', 'Shop No'], ['Tower', 'Tower'], ['Cost', 'Cost'], ['Occupation', 'Occupation'], ['FinanceAmount', 'Finance Amount'],
  ['PaymentMode', 'Payment Mode'], ['Other', 'Other'], ['Remark', 'Remark'], ['flagnewdate', 'Approved On']
];

export default function BookingdetailsPage({ companySelection, menuList = [] }) {
  const cpCode = text(companySelection?.selected?.code);
  const basePermission = getPagePermission(menuList, menuId);
  const permission = cpCode === '0' ? { ...basePermission, canEdit: false, canDelete: false } : basePermission;
  const pageTitle = basePermission.name || 'Booking Details';
  const [flag, setFlag] = useState('N');
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [, setError] = useToastState('', 'error');
  const [, setNotice] = useToastState('', 'success');
  const [selected, setSelected] = useState(null);
  const [remark, setRemark] = useState('');
  const [saving, setSaving] = useState(false);
  const [sort, setSort] = useState(null);
  const [exporting, setExporting] = useState(false);

  const loadRows = useCallback(async (signal) => {
    setLoading(true); setError('');
    try {
      const result = await getBookingDetails(cpCode, search.trim(), flag, signal);
      if (!signal?.aborted) setRows((Array.isArray(result) ? result : []).map(normalize));
    } catch (requestError) {
      if (requestError?.name !== 'AbortError' && !signal?.aborted) { setRows([]); setError(requestError.message || 'Unable to load booking details.'); }
    } finally { if (!signal?.aborted) setLoading(false); }
  }, [cpCode, search, flag]);
  useEffect(() => {
    if (!cpCode || !permission.canView) return undefined;
    const controller = new AbortController(); void loadRows(controller.signal);
    return () => controller.abort();
  }, [cpCode, permission.canView]);

  const displayedRows = useMemo(() => {
    if (!sort) return rows;
    const value = row => sort.key === 'BOOKINGDATE'
      ? text(row.TBOOKINGDATE || row.BOOKINGDATE)
      : text(row[sort.key]);
    return [...rows].sort((left, right) => {
      const a = value(left), b = value(right);
      if (['TTTIME', 'BOOKINGDATE'].includes(sort.key)) {
        const dateA = dateValue(a), dateB = dateValue(b);
        if (Number.isFinite(dateA) && Number.isFinite(dateB)) return sort.direction * (dateA - dateB);
      }
      if (['SRNOXT', 'COST'].includes(sort.key)) {
        const numberA = Number(a.replace(/[₹,\s]/g, '')), numberB = Number(b.replace(/[₹,\s]/g, ''));
        if (Number.isFinite(numberA) && Number.isFinite(numberB)) return sort.direction * (numberA - numberB);
      }
      return sort.direction * a.localeCompare(b, 'en-IN', { numeric: true, sensitivity: 'base' });
    });
  }, [rows, sort]);
  const exportRows = useMemo(() => displayedRows.map(row => [row.SRNOXT, row.TTTIME, row.TBOOKINGDATE || row.BOOKINGDATE, row.NAME, row.ADDRESS, row.CONTACTNO, row.WHATSAAPNO, row.SHOPNO, row.COST]), [displayedRows]);
  const exportHeaders = ['Sr/No', 'Date', 'Booking Date', 'Name', 'Address', 'Contact No', 'WhatsApp No', 'Flat/Shop No', 'Cost'];
  const tableColumns = [['SRNOXT', 'Sr/No'], ['TTTIME', 'Date'], ['BOOKINGDATE', 'Booking Date'], ['NAME', 'Name'], ['ADDRESS', 'Address'], ['CONTACTNO', 'Contact No'], ['SHOPNO', 'Flat/Shop No'], ['COST', 'Cost']];
  function downloadFile(data, filename, type) {
    const href = URL.createObjectURL(new Blob([data], { type }));
    const link = document.createElement('a');
    link.href = href; link.download = filename; document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  }
  function downloadCsv() {
    const content = [exportHeaders, ...exportRows].map(row => row.map(value => `"${safeCell(value).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    downloadFile(`\uFEFF${content}`, 'booking-details.csv', 'text/csv;charset=utf-8');
  }
  async function downloadExcel() {
    if (exporting) return;
    setExporting(true); setError('');
    try {
      const workbook = new ExcelJS.Workbook(); const worksheet = workbook.addWorksheet('Booking Details');
      worksheet.columns = exportHeaders.map(title => ({ header: title, width: Math.max(14, title.length + 2) }));
      exportRows.forEach(row => worksheet.addRow(row.map(safeCell)));
      worksheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
      worksheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF405189' } };
      worksheet.views = [{ state: 'frozen', ySplit: 1 }];
      worksheet.autoFilter = { from: 'A1', to: `${worksheet.getColumn(exportHeaders.length).letter}1` };
      for (let row = 1; row <= worksheet.rowCount; row++) {
        for (let column = 1; column <= exportHeaders.length; column++) {
          worksheet.getCell(row, column).border = {
            top: { style: 'thin', color: { argb: 'FFDDE2E8' } },
            bottom: { style: 'thin', color: { argb: 'FFDDE2E8' } },
            left: { style: 'thin', color: { argb: 'FFDDE2E8' } },
            right: { style: 'thin', color: { argb: 'FFDDE2E8' } }
          };
        }
      }
      downloadFile(await workbook.xlsx.writeBuffer(), 'booking-details.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    } catch (exportError) { setError(exportError.message || 'Unable to export booking details.'); }
    finally { setExporting(false); }
  }
  async function copyRows() {
    const content = [exportHeaders, ...exportRows].map(row => row.map(value => safeCell(value).replace(/[\t\r\n]/g, ' ')).join('\t')).join('\n');
    try { await navigator.clipboard.writeText(content); setNotice('Booking details copied to clipboard.'); }
    catch (copyError) { setError(copyError.message || 'Clipboard access is unavailable in this browser.'); }
  }
  function printReport() {
    const cleanupPrintMode = () => document.body.classList.remove('booking-list-printing');
    document.body.classList.add('booking-list-printing'); window.addEventListener('afterprint', cleanupPrintMode, { once: true }); window.print();
  }
  const openDetails = row => { setSelected(row); setRemark(text(row.REMARK)); setNotice(''); };
  async function confirmBooking() {
    if (!permission.canEdit) return setError('You do not have permission to confirm bookings.');
    if (!selected || !text(selected.BOOKINGID || selected.BOOKING_ID || selected.ID)) return setError('Select a valid booking.');
    if (remark.trim().length < 2) return setError('Please enter a remark of at least two characters.');
    if (!await confirmAction('Are you sure you want to confirm this booking?', { confirmButtonText: 'Yes, Confirm' })) return;
    setSaving(true); setError(''); setNotice('');
    const closeLoading = showLoadingAlert('Confirming booking...', 'Please wait while the booking is being confirmed.');
    try {
      const id = selected.BOOKINGID ?? selected.BOOKING_ID ?? selected.ID;
      const result = await approveBooking(cpCode, text(id), remark.trim());
      setNotice(result?.message || 'Status updated successfully');
      setSelected(null);
      await loadRows();
    } catch (requestError) { setError(requestError.message || 'Unable to confirm this booking.'); }
    finally { closeLoading(); setSaving(false); }
  }
  if (!cpCode || !permission.canView) return <div className="page-content"><div className="container-fluid"><div className="alert alert-warning">{!cpCode ? 'Select a company to view booking details.' : 'You do not have permission to view Booking Details.'}</div></div></div>;

  return <div className="page-content"><style>{`@media print{body.booking-list-printing *{visibility:hidden!important}body.booking-list-printing #booking-report-print,body.booking-list-printing #booking-report-print *{visibility:visible!important}body.booking-list-printing #booking-report-print{position:absolute!important;inset:0!important;width:100%!important;border:0!important}body.booking-list-printing .booking-no-print{display:none!important}body.booking-list-printing .table-responsive{overflow:visible!important}}`}</style><div className="container-fluid">
    <PageHeading title={pageTitle} subtitle="Review booking records and approval status."/>
    <div className="card" id="booking-report-print"><div className="card-header d-flex align-items-center justify-content-end flex-wrap gap-2"><div className="d-flex gap-2 flex-wrap booking-no-print" role="group" aria-label="Report actions"><button type="button" className="btn btn-soft-secondary btn-sm" onClick={() => void copyRows()} disabled={loading||saving||exporting||!displayedRows.length}><i className="ri-file-copy-line me-1"/>Copy</button><button type="button" className="btn btn-soft-success btn-sm" onClick={() => void downloadExcel()} disabled={loading||saving||exporting||!displayedRows.length}><i className="ri-file-excel-2-line me-1"/>{exporting?'Exporting…':'Excel'}</button><button type="button" id="btnPrintReport" className="btn btn-soft-primary btn-sm" onClick={printReport} disabled={loading||saving||exporting||!displayedRows.length}><i className="ri-printer-line me-1"/>Print</button><button type="button" className="btn btn-soft-secondary btn-sm" onClick={downloadCsv} disabled={loading||saving||exporting||!displayedRows.length}><i className="ri-download-line me-1"/>Export CSV</button></div></div>
      <div className="card-body booking-no-print"><form className="row align-items-end g-3" onSubmit={event => { event.preventDefault(); setSort(null); void loadRows(); }}>
        <div className="col-lg-2"><label className="form-label" htmlFor="FLAG">Status</label><select className="form-select" name="FLAG" id="FLAG" value={flag} onChange={event => setFlag(event.target.value)}><option value="">All</option><option value="N">Pending</option><option value="Y">Confirmed</option></select></div>
        <div className="col-lg-4"><label className="form-label" htmlFor="ContactNo">Search By Name/ContactNo/Address</label><input className="form-control" name="ContactNo" id="ContactNo" value={search} maxLength={100} placeholder="Search By Name/ContactNo/Address" onChange={event => setSearch(event.target.value)} /></div>
        <div className="col-lg-2"><div className="d-grid"><button className="btn btn-primary" id="btnSearch" type="submit" disabled={loading}>{loading ? 'Loading…' : 'Search'}</button></div></div>
      </form></div>
      <div className="card-body pt-0"><div className="table-responsive"><table id="example1" className="table table-sm table-bordered table-striped table-hover align-middle text-nowrap mb-0">
        <thead><tr>{tableColumns.map(([key, label]) => <th key={key} aria-sort={sort?.key===key?(sort.direction===1?'ascending':'descending'):'none'}><button type="button" className="btn btn-link text-reset p-0 fw-semibold text-decoration-none" onClick={() => setSort(current => ({ key, direction: current?.key === key ? -current.direction : 1 }))}>{label} <i className={sort?.key===key?(sort.direction===1?'ri-arrow-up-line':'ri-arrow-down-line'):'ri-arrow-up-down-line text-muted'}/></button></th>)}<th>Action</th></tr></thead>
        <tbody>{loading ? <tr><td colSpan="9" className="text-center"><span className="spinner-border spinner-border-sm me-2" role="status" />Loading bookings…</td></tr> : displayedRows.length ? displayedRows.map((row, index) => <tr key={text(row.BOOKINGID || row.BOOKING_ID || row.ID || index)}>
          <td>{text(row.SRNOXT)}</td><td>{text(row.TTTIME)}</td><td>{text(row.TBOOKINGDATE || row.BOOKINGDATE)}</td><td>{text(row.NAME)}</td><td>{text(row.ADDRESS)}</td>
          <td><a href={`tel:+91${encodeURIComponent(text(row.CONTACTNO))}`}>{text(row.CONTACTNO)}</a>{row.WHATSAAPNO && <div><a href={`https://wa.me/+91${encodeURIComponent(text(row.WHATSAAPNO).replace(/^\+?91/, ''))}`} target="_blank" rel="noreferrer">{text(row.WHATSAAPNO)}</a></div>}</td><td>{text(row.SHOPNO)}</td><td>{text(row.COST)}</td>
          <td><button type="button" className="btn btn-sm btn-primary me-1 btnDetailsShow" onClick={() => openDetails(row)}>Details</button>{permission.canEdit && String(row.FLAG) !== 'Y' && <button type="button" className="btn btn-sm btn-danger btnDetailsShow" onClick={() => openDetails(row)}>Confirm</button>}</td>
        </tr>) : <tr><td colSpan="9" className="text-center text-muted">No booking details found.</td></tr>}</tbody>
      </table></div></div>
    </div>
    {selected && <><style>{`@media print{body:not(.booking-list-printing) *{visibility:hidden!important}body:not(.booking-list-printing) .booking-print-modal,body:not(.booking-list-printing) .booking-print-modal *{visibility:visible!important}body:not(.booking-list-printing) .booking-print-modal{position:absolute!important;inset:0!important;background:#fff!important;padding:0!important}body:not(.booking-list-printing) .booking-print-modal .modal-dialog{max-width:none!important;margin:0!important}body:not(.booking-list-printing) .booking-print-modal .modal-content{border:0!important}body:not(.booking-list-printing) .booking-print-modal .modal-footer,body:not(.booking-list-printing) .booking-print-modal .btn-close{display:none!important}}`}</style><div id="myModal" className="modal d-block booking-print-modal" role="dialog" aria-modal="true" aria-labelledby="booking-detail-title" style={{ background: 'rgba(0,0,0,.45)' }}><div className="modal-dialog modal-dialog-centered modal-lg modal-dialog-scrollable"><div className="modal-content">
      <div className="modal-header"><h5 className="modal-title" id="booking-detail-title">Booking Details</h5><button type="button" className="btn-close" aria-label="Close" onClick={() => setSelected(null)} /></div>
      <div className="modal-body"><input type="hidden" id="id-field" value={text(selected.BOOKINGID || selected.BOOKING_ID || selected.ID)} /><input type="hidden" id="txtsrno" value={text(selected.BOOKINGID || selected.BOOKING_ID || selected.ID)} /><table className="table table-bordered table-striped"><tbody>{detailFields.map(([key, label]) => {
        const value = selected[key.toUpperCase()];
        if (key === 'Remark' && String(selected.FLAG) !== 'Y' && permission.canEdit) return <tr key={key}><th>{label}</th><td><textarea className="form-control" id="txtremark" aria-label="Remark" value={remark} maxLength={1000} onChange={event => setRemark(event.target.value)} /></td></tr>;
        if (key === 'flagnewdate' && String(selected.FLAG) !== 'Y') return null;
        return <tr key={key}><th>{label}</th><td>{key.includes('SignImage') && value ? <img src={text(value)} alt={label} className="img-fluid" style={{ maxHeight: 160 }} /> : text(value)}</td></tr>;
      })}</tbody></table>
        {(selected.OFFICIALSIGNIMAGE || selected.CUSTOMERSIGNIMAGE) && <div className="row g-3"><div className="col-md-6"><div className="fw-semibold">Official Signature</div><img src={text(selected.OFFICIALSIGNIMAGE)} alt="Official signature" className="img-fluid border p-1" style={{ maxHeight: 150 }} /></div><div className="col-md-6"><div className="fw-semibold">Customer Signature</div><img src={text(selected.CUSTOMERSIGNIMAGE)} alt="Customer signature" className="img-fluid border p-1" style={{ maxHeight: 150 }} /></div></div>}
      </div>
      <div className="modal-footer"><button type="button" id="btnPrint" className="btn btn-warning" onClick={() => window.print()}>Print</button><button type="button" className="btn btn-light" onClick={() => setSelected(null)}>Close</button>{permission.canEdit && String(selected.FLAG) !== 'Y' && <button type="button" className="btn btn-primary btnapproveFeedback" onClick={() => void confirmBooking()} disabled={saving}>{saving ? 'Saving…' : 'Approve Booking'}</button>}</div>
    </div></div></div></>}
  </div></div>;
}
