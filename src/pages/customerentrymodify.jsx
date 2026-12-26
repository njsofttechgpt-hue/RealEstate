import * as customerApi from '../services/sacchidanandApi.js';
import { useToastState } from '../utils/toastState.js';
import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { getAgreementExecutiveReport, getAgreementExecutivePageData, getAgreementPlotDetails, getCustomerEntryDetails, getCustomerEntryPageData, getProjectDetails, checkCustomerEntryAadhar, checkCustomerEntryMobile, saveAgreementExecutive, saveCustomerEntry, url } from '../services/sacchidanandApi.js';
import { getPagePermission } from '../services/pagePermission.js';
import SearchableSelect from '../components/SearchableSelect.jsx';
import AggrementFormat from '../sacchiAggrement/AggrementFormat.jsx';
import { confirmAction, showLoadingAlert } from '../utils/confirmation.js';
import PageHeading from '../components/PageHeading.jsx';

export const menuId = 16;
const text = value => value == null ? '' : String(value);
const cleanStatus = value => text(value).trim().replace(/\s*-\s*(?:success|danger|warning|info|primary|secondary|light|dark)\s*$/i, '').trim();
const agreementFormatType = value => {
  const label = cleanStatus(value).replace(/\s*\|\s*(?:success|danger|warning|info|primary|secondary|light|dark)\s*$/i, '').replace(/<\s*\/?\s*br\s*\/?\s*>/gi, ' ').trim();
  return /^token\b/i.test(label) ? 'Token/Agreement' : 'Agreement';
};
const normalize = row => Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key.toUpperCase(), value]));
const statuses = [['N', 'Pending (No Executive)'], ['Y', 'Confirmed (Executive Added)'], ['C', 'Cancelled'], ['T', 'Token'], ['A', 'All']];
const displayDate = value => {
  const raw = text(value).trim();
  if (!raw) return '';
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const local = raw.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return local ? `${local[3]}-${local[2]}-${local[1]}` : '';
};
const dateForApi = value => value ? `${value.slice(8, 10)}/${value.slice(5, 7)}/${value.slice(0, 4)}` : '';
const humanize = value => text(value).replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, char => char.toUpperCase());
const labelOptions = rows => (Array.isArray(rows) ? rows : []).map(normalize).map(row => ({ value: text(row.SRNO), label: text(row.NAME || row.TITLE || row.OCCUPATION || row.SRNO) })).filter(item => item.value);
const rowCompanyCode = row => {
  const normalized = normalize(row);
  const code = text(normalized.CPCODE || normalized.CP_CODE || normalized.CPNO || normalized.COMPANY_CODE || normalized.COMPANY_SRNO).trim();
  return /^\d+$/.test(code) && Number(code) > 0 ? code : '';
};

function ModalFrame({ title, onClose, children, size = 'modal-xl', danger = false, fullHeight = false }) {
  return <><div className="modal-backdrop fade show" onClick={onClose} /><div className="modal show d-block" style={fullHeight ? {overflowY:"auto",overscrollBehavior:"contain"} : undefined} role="dialog" aria-modal="true" aria-label={title} tabIndex="-1" onKeyDown={event => { if (event.key === 'Escape') onClose(); }}><div className={`modal-dialog ${fullHeight ? "" : "modal-dialog-centered modal-dialog-scrollable"} ${size}`} style={fullHeight ? {height:"auto",maxHeight:"none",minHeight:0} : undefined}><div className={`modal-content shadow ${danger ? 'border border-danger border-2' : 'border-0'}`} style={{...(danger ? {border:"2px solid #f06548"} : {}),...(fullHeight ? {height:"auto",maxHeight:"none",overflow:"visible"} : {})}}><div className={`modal-header ${danger ? 'bg-danger-subtle text-danger border-bottom border-danger' : 'bg-soft-primary'}`}><h5 className="modal-title">{title}</h5><button type="button" className="btn-close" aria-label="Close" onClick={onClose} /></div>{children}</div></div></div></>;
}

export function CustomerDetailsModal({ cpCode, entry, permission, onClose, onUpdated, startEditing = false }) {
  if (!entry) return null;
  return <CustomerDetailsEditor cpCode={cpCode} entry={entry} permission={permission} onClose={onClose} onUpdated={onUpdated} startEditing={startEditing} />;
}
export function PlotDetailsModal({ cpCode, entry, onClose, loadPlot = getAgreementPlotDetails }) {
  if (!entry) return null;
  return <PlotDetailsLoader cpCode={cpCode} entry={entry} onClose={onClose} loadPlot={loadPlot} />;
}
function ExecutiveAssignmentModal({ cpCode, entry, canEdit, onClose, onUpdated }) {
  if (!entry) return null;
  return <ExecutiveAssignmentEditor cpCode={cpCode} entry={entry} canEdit={canEdit} onClose={onClose} onUpdated={onUpdated} />;
}
function CustomerDetailsEditor({ cpCode, entry, permission, onClose, onUpdated, startEditing = false }) {
  const [form, setForm] = useState(null);
  const [details, setDetails] = useState(null);
  const [isEditing, setIsEditing] = useState(startEditing && permission.canEdit);
  const [titles, setTitles] = useState([]);
  const [occupations, setOccupations] = useState([]);
  const [files, setFiles] = useState({ PANImg: null, AadharImg: null });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useToastState('', 'error');
  const [notice, setNotice] = useToastState('', 'success');
  const [checking, setChecking] = useState(false);
  const canEdit = permission.canEdit;
  const reportMode = entry.source === 'customerdetails';

  useEffect(() => {
    const controller = new AbortController();
    const customerCode = text(entry.CUST_CODE);
    Promise.all([
      getCustomerEntryPageData(cpCode, controller.signal),
      reportMode ? customerApi.getCustomerCreationCustomer(cpCode, customerCode, controller.signal) : getCustomerEntryDetails(cpCode, text(entry.SRNO), customerCode, controller.signal)
    ]).then(([masters, detail]) => {
      if (controller.signal.aborted) return;
      setTitles(labelOptions(masters?.titles));
      setOccupations(labelOptions(masters?.occupations));
      const row = normalize(detail);
      setDetails(row);
      setForm({
        CUST_CODESRNO: text(row.CUST_CODE || customerCode), TITLE_CODE: text(row.TITLE_CODE),
        FIRST_NAME: text(row.FIRST_NAME), MIDDLE_NAME: text(row.MIDDLE_NAME), LAST_NAME: text(row.LAST_NAME),
        MOBILE_NO: text(row.MOBILE_NO), OPTION_CONTACT_NO: text(row.OPTION_CONTACT_NO), EMAIL: text(row.EMAIL),
        AGE: text(row.AGE), DOB: displayDate(row.DOB), OCCUPATION_CODE: text(row.OCCUPATION_CODE),
        STATE: text(row.STATE), CITY: text(row.CITY), PINCODE: text(row.PINCODE), ADDRESS: text(row.ADDRESS),
        PAN_CARD_NO: text(row.PAN_CARD_NO), PAN_CARD_IMG: text(row.PAN_CARD_IMG), AADHAR_NO: text(row.AADHAR_NO),
        AADHAR_IMG: text(row.AADHAR_IMG), NOMINEE_NAME: text(row.NOMINEE_NAME), NOMINEE_DOB: displayDate(row.NOMINEE_DOB),
        NOMINEE_AGE: text(row.NOMINEE_AGE), NOMINEE_AADHAR: text(row.NOMINEE_AADHAR),
        NOMINEE_RELATION: text(row.NOMINEE_RELATION), NOMINEE_PAN: text(row.NOMINEE_PAN)
      });
    }).catch(err => { if (!controller.signal.aborted) setError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [cpCode, entry.CUST_CODE, entry.SRNO, reportMode]);

  const update = (key, value) => setForm(current => ({ ...current, [key]: value }));
  async function checkField(kind) {
    if (!form) return;
    const value = kind === 'mobile' ? form.MOBILE_NO : form.AADHAR_NO;
    const expected = kind === 'mobile' ? 10 : 12;
    if (value.length !== expected || !/^\d+$/.test(value)) return;
    if (reportMode && kind === 'aadhar') return; // Existing save endpoint validates duplicate Aadhaar.
    setChecking(true); setNotice('');
    try {
      const result = kind === 'mobile'
        ? await (reportMode ? customerApi.checkCustomerCreationMobile(cpCode, form.CUST_CODESRNO, value) : checkCustomerEntryMobile(cpCode, text(entry.SRNO), form.CUST_CODESRNO, value))
        : await checkCustomerEntryAadhar(cpCode, text(entry.SRNO), form.CUST_CODESRNO, value);
      if (result?.warning) setNotice(result.warning);
    } catch (err) { setError(err.message); }
    finally { setChecking(false); }
  }
  function selectImage(field, file) {
    setError('');
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { setError('Image must be 2 MB or less.'); return; }
    if (!/\.(jpe?g|png|gif)$/i.test(file.name)) { setError('Only JPG, PNG and GIF images are supported.'); return; }
    setFiles(current => ({ ...current, [field]: file }));
  }
  async function submit(event) {
    event.preventDefault();
    if (!form) return;
    setError(''); setNotice('');
    if (!form.TITLE_CODE || !form.FIRST_NAME.trim() || !form.MIDDLE_NAME.trim() || !form.LAST_NAME.trim()) return setError('Select Title and enter First, Middle and Last Name.');
    if (form.MOBILE_NO.length !== 10 || !/^\d+$/.test(form.MOBILE_NO)) return setError('Enter valid Contact No.');
    if (!form.AGE.trim() || !form.OCCUPATION_CODE || !form.STATE.trim() || !form.CITY.trim()) return setError('Enter Age, Occupation, State and City.');
    if (form.PINCODE.length !== 6 || !/^\d+$/.test(form.PINCODE)) return setError('Enter valid Pincode.');
    if (form.ADDRESS.trim().length <= 4) return setError('Enter valid address.');
    if (form.AADHAR_NO.length !== 12 || !/^\d+$/.test(form.AADHAR_NO)) return setError('Enter valid Aadhaar number.');
    if (!form.NOMINEE_NAME.trim() || !form.NOMINEE_AGE.trim() || !form.NOMINEE_RELATION.trim()) return setError('Enter nominee name, age and relation.');
    if (form.PAN_CARD_NO && form.PAN_CARD_NO.length !== 10) return setError('Enter valid PAN Card No.');
    if (form.EMAIL && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.EMAIL)) return setError('Please Enter Valid Email.');
    if (!await confirmAction(`Update customer details for ${form.FIRST_NAME} ${form.LAST_NAME}?`, { confirmButtonText: 'Yes, Update' })) return;
    const body = new FormData();
    if (!reportMode) body.append('SRNO', text(entry.SRNO));
    if (reportMode && (!/^\d+$/.test(form.CUST_CODESRNO) || Number(form.CUST_CODESRNO) <= 0 || form.CUST_CODESRNO !== text(entry.CUST_CODE))) return setError('Invalid existing customer code.');
    Object.entries(form).forEach(([key, value]) => body.append(key, key === 'DOB' || key === 'NOMINEE_DOB' ? dateForApi(value) : text(value)));
    if (files.PANImg) body.append('PANImg', files.PANImg);
    if (files.AadharImg) body.append('AadharImg', files.AadharImg);
    setSaving(true);
    const closeLoading = showLoadingAlert('Updating customer details...');
    try {
      const result = await (reportMode ? customerApi.saveCustomerCreationCustomer(cpCode, body) : saveCustomerEntry(cpCode, body));
      onUpdated(result.message || 'Customer updated successfully.');
    } catch (err) { setError(err.message); }
    finally { closeLoading(); setSaving(false); }
  }

  const customerDate = (value, includeTime = false) => {
    const raw = text(value).trim();
    const match = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{2}:\d{2}))?/);
    if (match) return `${match[3].padStart(2, '0')}/${match[2].padStart(2, '0')}/${match[1]}${includeTime && match[4] ? ' ' + match[4] : ''}`;
    return raw;
  };
  const masterLabel = (options, code) => options.find(item => text(item.value) === text(code))?.label || text(code);
  const customerTitle = masterLabel(titles, form?.TITLE_CODE);
  const fullName = [customerTitle === text(form?.TITLE_CODE) && /^\d+$/.test(customerTitle) ? '' : customerTitle, form?.FIRST_NAME, form?.MIDDLE_NAME, form?.LAST_NAME].filter(value => text(value).trim()).join(' ');
  const occupationLabel = masterLabel(occupations, form?.OCCUPATION_CODE);
  const imageLink = value => text(value).trim() ? <a className="btn btn-soft-primary btn-sm py-1 px-2" href={url(`/Images/${encodeURIComponent(text(value).trim())}`)} target="_blank" rel="noreferrer"><i className="ri-image-line me-1" aria-hidden="true"/>View image</a> : '—';
  const customerSection = (title, icon, fields, columns = 3) => <section className="border rounded-3 overflow-hidden mb-2">
    <div className="bg-light border-bottom px-2 py-1 d-flex align-items-center gap-2"><i className={`${icon} text-primary fs-16`} aria-hidden="true"/><h6 className="mb-0 fw-semibold">{title}</h6></div>
    <div className="row gx-3 gy-1 px-3 py-2">{fields.map(([label,value,wide]) => <div key={label} className={wide ? 'col-12' : `col-12 col-sm-6 col-lg-${12/columns}`} style={{fontSize:13}}><span className="text-muted me-2">{label}:</span><span className="fw-medium text-break">{typeof value === 'string' ? value.trim() || '—' : value ?? '—'}</span></div>)}</div>
  </section>;
  const fullAddress = [form?.ADDRESS,form?.CITY,form?.STATE,form?.PINCODE].map(value => text(value).trim()).filter(Boolean).join(', ');
  return <ModalFrame title={isEditing ? 'Update Customer Details' : 'Customer Details'} onClose={onClose} size={isEditing ? "modal-lg" : "modal-xl"} fullHeight={!isEditing}><form onSubmit={submit} className={`d-flex flex-column ${isEditing ? 'overflow-hidden' : ''}`} style={{minHeight:0}}><div className="modal-body p-3" style={{overflowY:isEditing?'auto':'visible',minHeight:0,flex:isEditing?undefined:'0 0 auto'}}>
    {loading && <div className="text-center py-5"><div className="spinner-border spinner-border-sm text-primary me-2" role="status" />Loading customer details...</div>}
    {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}{notice && <div className="alert alert-warning py-2" role="status">{notice}</div>}
    {!loading && form && !isEditing && details && <>
      <div className="border rounded-3 bg-primary-subtle px-3 py-2 mb-2"><div className="d-flex align-items-center gap-3 flex-wrap">
        <div className="avatar-sm flex-shrink-0"><span className="avatar-title bg-primary text-white rounded-3 fs-22"><i className="ri-user-3-line" aria-hidden="true"/></span></div>
        <div className="flex-grow-1"><div className="text-muted small mb-1">Customer Profile</div><h5 className="mb-1 text-break">{fullName || text(entry.NAME_DTL) || '—'}</h5></div>
        <div className="ms-auto text-end"><div className="text-muted small mb-1"><i className="ri-calendar-check-line me-1" aria-hidden="true"/>Registration Date &amp; Time</div><div className="fw-semibold">{customerDate(details.REG_TIME,true) || '—'}</div></div>
      </div></div>
      {customerSection('Personal & Contact Information','ri-user-line',[['Age',form.AGE],['Date of Birth',customerDate(details.DOB)],['Occupation',occupationLabel],['Mobile No.',form.MOBILE_NO],['Alternate Contact',form.OPTION_CONTACT_NO],['Email',form.EMAIL]])}
      {customerSection('Address Details','ri-map-pin-line',[['Address',fullAddress,true]])}
      {customerSection('Identity Documents','ri-bank-card-line',[['PAN Card No.',form.PAN_CARD_NO],['Aadhaar No.',form.AADHAR_NO],['PAN Document',imageLink(form.PAN_CARD_IMG)],['Aadhaar Document',imageLink(form.AADHAR_IMG)]],2)}
      {customerSection('Nominee Details','ri-group-line',[['Nominee Name',form.NOMINEE_NAME],['Relation',form.NOMINEE_RELATION],['Age',form.NOMINEE_AGE],['Date of Birth',customerDate(details.NOMINEE_DOB)],['PAN Card No.',form.NOMINEE_PAN],['Aadhaar No.',form.NOMINEE_AADHAR]])}
    </>}
    {!loading && form && isEditing && <><input type="hidden" name="CUST_CODESRNO" value={form.CUST_CODESRNO} readOnly /><div className="row g-3">
      <div className="col-12 col-md-4"><SearchableSelect id="customer-title" label="Title *" options={titles} value={form.TITLE_CODE} onChange={value => update('TITLE_CODE', value)} disabled={!canEdit} placeholder="Select Title" /></div>
      {['FIRST_NAME', 'MIDDLE_NAME', 'LAST_NAME'].map(key => <div className="col-12 col-md-4" key={key}><label className="form-label" htmlFor={`customer-${key}`}>{humanize(key)} *</label><input id={`customer-${key}`} className="form-control" maxLength={50} value={form[key]} disabled={!canEdit} onChange={event => update(key, event.target.value)} /></div>)}
      <div className="col-12 col-md-4"><label className="form-label" htmlFor="customer-mobile">Mobile No *</label><input id="customer-mobile" className="form-control" maxLength={10} inputMode="numeric" value={form.MOBILE_NO} disabled={!canEdit} onChange={event => update('MOBILE_NO', event.target.value.replace(/\D/g, ''))} onBlur={() => checkField('mobile')} /></div>
      <div className="col-12 col-md-4"><label className="form-label" htmlFor="customer-alt-mobile">Alternate Contact</label><input id="customer-alt-mobile" className="form-control" maxLength={15} value={form.OPTION_CONTACT_NO} disabled={!canEdit} onChange={event => update('OPTION_CONTACT_NO', event.target.value)} /></div>
      <div className="col-12 col-md-4"><label className="form-label" htmlFor="customer-email">Email</label><input id="customer-email" type="email" className="form-control" value={form.EMAIL} disabled={!canEdit} onChange={event => update('EMAIL', event.target.value)} /></div>
      <div className="col-12 col-md-4"><label className="form-label" htmlFor="customer-age">Age *</label><input id="customer-age" className="form-control" maxLength={3} value={form.AGE} disabled={!canEdit} onChange={event => update('AGE', event.target.value)} /></div>
      <div className="col-12 col-md-4"><label className="form-label" htmlFor="customer-dob">Date of Birth</label><input id="customer-dob" type="date" className="form-control" value={form.DOB} disabled={!canEdit} onChange={event => update('DOB', event.target.value)} /></div>
      <div className="col-12 col-md-4"><SearchableSelect id="customer-occupation" label="Occupation *" options={occupations} value={form.OCCUPATION_CODE} onChange={value => update('OCCUPATION_CODE', value)} disabled={!canEdit} placeholder="Select Occupation" /></div>
      {['STATE', 'CITY'].map(key => <div className="col-12 col-md-4" key={key}><label className="form-label" htmlFor={`customer-${key}`}>{humanize(key)} *</label><input id={`customer-${key}`} className="form-control" value={form[key]} disabled={!canEdit} onChange={event => update(key, event.target.value)} /></div>)}
      <div className="col-12 col-md-4"><label className="form-label" htmlFor="customer-pincode">Pincode *</label><input id="customer-pincode" className="form-control" maxLength={6} inputMode="numeric" value={form.PINCODE} disabled={!canEdit} onChange={event => update('PINCODE', event.target.value.replace(/\D/g, ''))} /></div>
      <div className="col-12"><label className="form-label" htmlFor="customer-address">Address *</label><textarea id="customer-address" className="form-control" rows="2" value={form.ADDRESS} disabled={!canEdit} onChange={event => update('ADDRESS', event.target.value)} /></div>
      <div className="col-12"><hr className="my-1" /><h6 className="mb-0">Identity Documents</h6></div>
      <div className="col-12 col-md-6"><label className="form-label" htmlFor="customer-pan">PAN Card No</label><input id="customer-pan" className="form-control text-uppercase" maxLength={10} value={form.PAN_CARD_NO} disabled={!canEdit} onChange={event => update('PAN_CARD_NO', event.target.value.toUpperCase())} />{form.PAN_CARD_IMG && <a className="small d-block mt-1" href={url(`/Images/${encodeURIComponent(form.PAN_CARD_IMG)}`)} target="_blank" rel="noreferrer">View current PAN image</a>}{canEdit && <input className="form-control form-control-sm mt-2" type="file" accept=".jpg,.jpeg,.png,.gif" disabled={saving} onChange={event => selectImage('PANImg', event.target.files?.[0])} />}{files.PANImg && <small className="text-muted">{files.PANImg.name}</small>}</div>
      <div className="col-12 col-md-6"><label className="form-label" htmlFor="customer-aadhar">Aadhaar No *</label><input id="customer-aadhar" className="form-control" maxLength={12} inputMode="numeric" value={form.AADHAR_NO} disabled={!canEdit} onChange={event => update('AADHAR_NO', event.target.value.replace(/\D/g, ''))} onBlur={() => checkField('aadhar')} />{form.AADHAR_IMG && <a className="small d-block mt-1" href={url(`/Images/${encodeURIComponent(form.AADHAR_IMG)}`)} target="_blank" rel="noreferrer">View current Aadhaar image</a>}{canEdit && <input className="form-control form-control-sm mt-2" type="file" accept=".jpg,.jpeg,.png,.gif" disabled={saving} onChange={event => selectImage('AadharImg', event.target.files?.[0])} />}{files.AadharImg && <small className="text-muted">{files.AadharImg.name}</small>}</div>
      <div className="col-12"><hr className="my-1" /><h6 className="mb-0">Nominee Details</h6></div>
      {['NOMINEE_NAME', 'NOMINEE_AGE', 'NOMINEE_RELATION', 'NOMINEE_AADHAR', 'NOMINEE_PAN'].map(key => <div className="col-12 col-md-4" key={key}><label className="form-label" htmlFor={`customer-${key}`}>{humanize(key)}{['NOMINEE_NAME', 'NOMINEE_AGE', 'NOMINEE_RELATION'].includes(key) ? ' *' : ''}</label><input id={`customer-${key}`} className="form-control" value={form[key]} disabled={!canEdit} onChange={event => update(key, key === 'NOMINEE_PAN' ? event.target.value.toUpperCase() : event.target.value)} /></div>)}
      <div className="col-12 col-md-4"><label className="form-label" htmlFor="customer-nominee-dob">Nominee DOB</label><input id="customer-nominee-dob" type="date" className="form-control" value={form.NOMINEE_DOB} disabled={!canEdit} onChange={event => update('NOMINEE_DOB', event.target.value)} /></div>
    </div></>}
  </div><div className="modal-footer"><button type="button" className="btn btn-light" onClick={onClose}>Close</button>{canEdit && form && !isEditing && <button type="button" className="btn btn-primary" onClick={() => setIsEditing(true)}>Edit Customer</button>}{canEdit && isEditing && <button className="btn btn-primary" type="submit" disabled={loading || saving || checking || !form}>{saving ? 'Saving...' : 'Update Customer'}</button>}</div></form></ModalFrame>;
}

function PlotDetailsLoader({ cpCode, entry, onClose, loadPlot }) {
  const [plot, setPlot] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useToastState('', 'error');
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError(''); setPlot(null);
    loadPlot(cpCode, text(entry.SRNO), controller.signal).then(result => {
      const record = Array.isArray(result) ? result.find(item => item && !Array.isArray(item) && typeof item === 'object') : result;
      if (!controller.signal.aborted) setPlot(normalize(record));
    }).catch(err => { if (!controller.signal.aborted) setError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [cpCode, entry.SRNO, loadPlot]);
  const details = useMemo(() => {
    const excluded = new Set(['SRNO', 'PLOT_SRNO', 'IMG', 'IMAGE', 'PROJECT_IMG']);
    const rows = Object.entries(plot || {}).filter(([key]) => !excluded.has(key));
    if (!rows.some(([, value]) => value != null && text(value).trim() !== '')) return null;
    const used = new Set();
    const canonical = key => key.replace(/[^A-Z0-9]/gi, '').toUpperCase();
    const pick = aliases => {
      const keys = aliases.map(canonical);
      const matches = keys.flatMap(key => rows.filter(([name]) => canonical(name) === key && !used.has(name)));
      const match = matches.find(([, value]) => text(value).trim() !== '') || matches[0];
      if (!match) return '';
      used.add(match[0]);
      return text(match[1]).trim();
    };
    const field = (label, aliases, format = 'text') => ({ label, value: pick(aliases), format });
    const project = pick(['PROJECT_NAME', 'PROJECT_DTL', 'PROJECT_DETAILS', 'PROJECT', 'NAME']);
    const plotNo = pick(['PLOT_NO', 'PLOT_NUMBER', 'PLOTNO']);
    const status = cleanStatus(pick(['PLOT_STATUS', 'STATUS', 'AGREEMENT_STATUS', 'SSTATUS', 'TTYPE']));
    const dimensions = [
      field('Measurement', ['MEASUREMENT', 'MEASURE']),
      field('Area sq.mtr.', ['AREA_SQ_MTR', 'AREA_SQMTR', 'SQ_MTR']),
      field('Area sq.ft.', ['AREA_SQ_FT', 'AREA_SQFT', 'SQ_FT']),
      field('B.V.', ['BV', 'B_V', 'BUSINESS_VOLUME'])
    ];
    const payment = [
      field('Total Cost', ['TOTAL_COST', 'TOTAL_AMT', 'TOTAL_AMOUNT', 'PLOT_COST', 'PLOT_AMOUNT', 'COST'], 'amount'),
      field('Down Payment', ['DOWN_PAYMENT', 'DOWN_PAYMENT_AMT', 'DOWN_PAYMENT_AMOUNT', 'DP_AMOUNT', 'DP_AMT', 'DOWNPAYMENT'], 'amount'),
      field('Balance Amt.', ['BALANCE_AMT', 'BALANCE_AMOUNT', 'BAL_AMT', 'BALANCE', 'BAL_AMT_VAL'], 'amount'),
      field('EMI Amount', ['EMI_AMOUNT', 'EMI_AMT', 'EMI', 'INSTALLMENT_AMOUNT'], 'amount'),
      field('Rate', ['RATE', 'PLOT_RATE'], 'amount'),
      field('Tenure', ['TENURE', 'TENNURE'])
    ];
    const dates = [
      field('Booking Date', ['BOOKING_DATE', 'BOOK_DATE', 'BOOKING_DT'], 'date'),
      field('Agreement Date', ['AGREEMENT_DATE', 'AGREEMENT_DT', 'AGREE_DATE', 'AGR_DATE'], 'date'),
      field('EMI Start Date', ['EMI_START_DATE', 'EMI_START_DT', 'EMI_DATE', 'INSTALLMENT_START_DATE'], 'date')
    ];
    const location = [
      field('Mauja', ['MAUJA', 'MOUZA']), field('Khasara', ['KHASARA', 'KHASRA', 'KHASARA_NO']),
      field('PHN', ['PHN', 'PHN_NO']), field('Rera No', ['RERA_NO', 'RERA_NUMBER', 'RERA']),
      field('Taluka', ['TALUKA', 'TEHSIL']), field('District', ['DISTRICT'])
    ];
    const direction = ['East', 'West', 'North', 'South'].map(label => field(label, [label.toUpperCase(), `${label.toUpperCase()}_SIDE`]));
    const extra = rows.filter(([key, value]) => !used.has(key) && value != null && text(value).trim() !== '')
      .map(([key, value]) => ({ label: humanize(key), value: text(value), format: 'text' }));
    return { project, plotNo, status, dimensions, payment, dates, location, direction, extra };
  }, [plot]);
  const formatValue = ({ value, format }) => {
    if (!value) return '—';
    if (format === 'amount' && /^-?\d+(\.\d+)?$/.test(value) && Number.isFinite(Number(value))) return Number(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (format === 'date') {
      const match = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:$|[T ])/);
      if (match) return `${match[3].padStart(2, '0')}/${match[2].padStart(2, '0')}/${match[1]}`;
    }
    return value;
  };
  const section = (title, icon, fields, cols = 'col-6', highlight = false) => <section className="border rounded-3 overflow-hidden">
    <div className="bg-light border-bottom px-2 py-1 d-flex align-items-center gap-2"><i className={`${icon} text-primary fs-16`} aria-hidden="true"/><h6 className="mb-0 fw-semibold">{title}</h6></div>
    <div className="row gx-3 gy-1 px-3 py-2">{fields.map((item,index) => <div className={cols} key={`${item.label}-${index}`}><div className={`d-flex flex-wrap justify-content-between gap-1 ${highlight && index === 0 ? 'bg-primary-subtle rounded px-1' : ''}`} style={{fontSize:13}}><span className="text-muted">{item.label}:</span><span className={`fw-semibold text-break ${highlight && index === 0 ? 'text-primary' : ''}`}>{formatValue(item)}</span></div></div>)}</div>
  </section>;
  const statusClass = value => {
    const status = text(value).toLowerCase();
    return status.includes('cancel') || status === 'sold' ? 'danger' : status === 'agreement' || status === 'available' || status === 'active' || status === 'confirmed' ? 'success' : status.includes('token') || status.includes('pending') || status === 'inactive' ? 'warning' : 'secondary';
  };
  const entryStatus = cleanStatus(entry.TTYPE || entry.STATUS);
  const cancelledStatus = [entryStatus,details?.status].find(value => /^cancelled\s*\(\s*(customer|own)\s*\)/i.test(text(value)));
  const summaryStatus = cancelledStatus || details?.status || entryStatus;
  const tone = cancelledStatus ? 'danger' : 'primary';
  const total = details?.payment[0];
  const area = details?.dimensions[2]?.value;
  const rate = details?.payment[4]?.value;
  return <ModalFrame title="Plot Details" onClose={onClose} size="modal-xl" danger={!!cancelledStatus} fullHeight><div className="modal-body p-3 executive-assignment-view" style={{overflow:"visible",flex:"0 0 auto"}}>
    {loading && <div className="text-center py-5"><div className="spinner-border spinner-border-sm text-primary me-2" role="status" />Loading plot details...</div>}
    {error && <div className="alert alert-danger mb-0" role="alert">{error}</div>}
    {!loading && !error && details && <>
      <style>{`
        .executive-assignment-view .executive-summary-card{border:1px solid var(--bs-border-color,#e9ebec);border-left:4px solid var(--vz-primary,#405189);border-radius:7px;padding:8px 10px;background:var(--bs-body-bg,#fff)}
        .executive-assignment-view .executive-summary-card.executive-summary-cancelled{border:1px solid #f06548;border-left:4px solid #f06548}
        .executive-assignment-view .executive-summary-grid{display:grid;grid-template-columns:minmax(0,2.5fr) minmax(0,.65fr) minmax(0,1.2fr) minmax(0,1.15fr) minmax(0,1.65fr);gap:12px;align-items:center}
        .executive-assignment-view .executive-summary-customer{display:flex;align-items:center;gap:10px;border-right:1px solid var(--bs-border-color,#e9ebec);padding-right:10px;min-width:0}
        .executive-assignment-view .executive-summary-icon{width:42px;height:42px;flex:0 0 42px;display:grid;place-items:center;border-radius:7px;font-size:22px}
        .executive-assignment-view .executive-summary-label{font-size:10px;letter-spacing:.35px;text-transform:uppercase;margin-bottom:3px;line-height:1.3}
        .executive-assignment-view .executive-summary-value{font-size:14px;font-weight:600;overflow-wrap:anywhere;line-height:1.4}
        .executive-assignment-view .executive-summary-payment{border-radius:5px;padding:7px 12px;min-width:0}
        .executive-assignment-view .executive-summary-amount{font-size:20px;font-weight:700;line-height:1.25;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
        @media(max-width:1199.98px){.executive-assignment-view .executive-summary-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.executive-assignment-view .executive-summary-customer{grid-column:span 2;border-right:0}.executive-assignment-view .executive-summary-payment{grid-column:3;grid-row:1}}
        @media(max-width:575.98px){.executive-assignment-view .executive-summary-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.executive-assignment-view .executive-summary-customer,.executive-assignment-view .executive-summary-payment{grid-column:1/-1;grid-row:auto}}
        .executive-assignment-view{max-height:none!important;overflow:visible!important;flex:0 0 auto}
      `}</style>
      <section className={`executive-summary-card mb-2 ${cancelledStatus ? 'executive-summary-cancelled' : ''}`}><div className="executive-summary-grid">
        <div className="executive-summary-customer"><div className={`executive-summary-icon bg-${tone}-subtle text-${tone}`}><i className="ri-user-3-line" aria-hidden="true"/></div><div style={{minWidth:0}}><div className="executive-summary-label text-muted">Customer</div><div className="fw-semibold text-break">{text(entry.NAME_DTL) || '—'}</div><div className="d-flex flex-wrap gap-2 small"><span>{text(entry.MOBILE_NO) || '—'}</span>{summaryStatus && <span className={`badge bg-${statusClass(summaryStatus)}-subtle text-${statusClass(summaryStatus)}`}>{summaryStatus}</span>}</div></div></div>
        {[['Plot No.',details.plotNo || text(entry.PLOT_NO)],['Project',details.project],['Measurement',details.dimensions[0]?.value]].map(([label,value]) => <div key={label}><div className="executive-summary-label text-muted">{label}</div><div className="executive-summary-value">{value || '—'}</div></div>)}
        <div className={`executive-summary-payment bg-${tone}-subtle`}><div className={`executive-summary-label text-${tone}`}>Total Plot Cost</div><div className={`executive-summary-amount text-${tone}`}>{total?.value ? `₹${formatValue(total)}` : '—'}</div>{area && rate && <div className="small text-muted">{area} × {rate}</div>}</div>
      </div></section>
      <div className="row g-2">
        <div className="col-12 col-lg-6"><div className="row g-2">
          <div className="col-12">{section('Plot Information', 'ri-ruler-2-line', details.dimensions, 'col-12 col-sm-6')}</div>
          <div className="col-12">{section('Payment Details', 'ri-wallet-3-line', details.payment, 'col-12 col-sm-6', true)}</div>
        </div></div>
        <div className="col-12 col-lg-6"><div className="row g-2">
          <div className="col-12">{section('Project Information', 'ri-building-2-line', details.location, 'col-12 col-sm-6')}</div>
          <div className="col-12">{section('Plot Directions', 'ri-compass-3-line', details.direction, 'col-12 col-sm-6')}</div>
        </div></div>
        <div className="col-12">{section('Important Dates','ri-calendar-line',details.dates,'col-12 col-sm-4')}</div>
        {details.extra.length > 0 && <div className="col-12">{section('Additional Details', 'ri-information-line', details.extra, 'col-12 col-sm-6 col-lg-4')}</div>}
      </div>
    </>}
    {!loading && !error && !details && <div className="alert alert-info mb-0">No plot details were returned.</div>}
  </div><div className="modal-footer"><button type="button" className="btn btn-light" onClick={onClose}>Close</button></div></ModalFrame>;
}

export function ExecutiveAssignmentEditor({ cpCode, entry, canEdit: hasEditPermission, onClose, onUpdated }) {
  const effectiveCpCode = rowCompanyCode(entry) || text(cpCode).trim();
  const [executives, setExecutives] = useState([]);
  const [memberCode, setMemberCode] = useState('');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useToastState('', 'error');
  const [loaded, setLoaded] = useState(false);
  const [plotDetails, setPlotDetails] = useState(null);
  const [plotDetailsLoading, setPlotDetailsLoading] = useState(true);
  const [plotDetailsError, setPlotDetailsError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setPlotDetails(null); setPlotDetailsLoading(true); setPlotDetailsError('');
    async function loadPlotDetails() {
      try {
        const result = await getAgreementPlotDetails(effectiveCpCode, text(entry.SRNO), controller.signal);
        const record = Array.isArray(result) ? result.find(item => item && !Array.isArray(item) && typeof item === 'object') : result;
        if (!controller.signal.aborted) setPlotDetails(normalize(record));
      } catch (err) {
        if (!controller.signal.aborted) setPlotDetailsError(err.message);
      } finally {
        if (!controller.signal.aborted) setPlotDetailsLoading(false);
      }
    }
    loadPlotDetails();
    return () => controller.abort();
  }, [effectiveCpCode, entry.SRNO]);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError(''); setExecutives([]); setRows([]); setMemberCode(''); setLoaded(false);
    const originalCode = text(entry.MEMB_CODE).trim();
    const assignedCode = /^(?:0+|-*)$/.test(originalCode) ? '' : originalCode;
    async function load() {
      let data;
      let listOnly = false;
      try {
        data = await getAgreementExecutivePageData(effectiveCpCode, text(entry.SRNO), assignedCode, 'N', controller.signal);
      } catch (err) {
        if (controller.signal.aborted || !/selected executive is not valid/i.test(text(err?.message))) throw err;
        // Try list-only initialization without an assigned executive, not a different customer's code.
        listOnly = true;
        data = await getAgreementExecutivePageData(effectiveCpCode, text(entry.SRNO), assignedCode ? '' : '0', 'N', controller.signal);
      }
      if (controller.signal.aborted) return;
      const normalized = (Array.isArray(data?.executives) ? data.executives : []).filter(item => item && typeof item === 'object' && !Array.isArray(item)).map(normalize).filter(item => text(item.MEMB_CODE).trim() && !/^(?:0+|-+)$/.test(text(item.MEMB_CODE).trim()));
      setExecutives(normalized);
      const assigned = assignedCode ? text(data?.assignedMemberCode || assignedCode).trim() : '';
      const validAssigned = assigned && normalized.some(item => text(item.MEMB_CODE).trim() === assigned);
      const hierarchy = validAssigned && !listOnly && Array.isArray(data?.rows) ? data.rows.map(normalize) : [];
      setMemberCode(validAssigned ? assigned : '');
      setRows(hierarchy); setLoaded(hierarchy.length > 0);
      if (!normalized.length) setError('No executive list was returned. Please check the executive page-data API.');
    }
    load().catch(err => { if (!controller.signal.aborted) setError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [effectiveCpCode, entry.SRNO, entry.MEMB_CODE]);
  const plotField = aliases => {
    const keys = aliases.map(key => key.replace(/[^A-Z0-9]/gi, '').toUpperCase());
    const match = Object.entries(plotDetails || {}).find(([key, value]) =>
      keys.includes(key.replace(/[^A-Z0-9]/gi, '').toUpperCase()) && text(value).trim() !== ''
    );
    return text(match?.[1]).trim();
  };
  const plotName = text(entry.NAME_DTL || entry.CUST_DTL || entry.NAME) || '—';
  const plotMobile = text(entry.MOBILE_NO) || '—';
  const plotStatus = cleanStatus(entry.TTYPE || entry.STATUS);
  const isCancelled = /^cancelled\s*\(\s*(customer|own)\s*\)$/i.test(plotStatus.replace(/\s*\|\s*danger$/i, '').trim());
  const canEdit = hasEditPermission && !isCancelled;
  const plotStatusTone = plotStatus.toLowerCase().includes('cancel') || plotStatus.toLowerCase() === 'sold'
    ? 'danger'
    : ['agreement', 'available', 'active', 'confirmed'].includes(plotStatus.toLowerCase())
      ? 'success'
      : plotStatus.toLowerCase().includes('token') || plotStatus.toLowerCase().includes('pending') || plotStatus.toLowerCase() === 'inactive'
        ? 'warning'
        : 'secondary';
  const plotNumber = plotField(['PLOT_NO', 'PLOT_NUMBER', 'PLOTNO']) || text(entry.PLOT_NO) || '—';
  const plotProject = plotField(['PROJECT_NAME', 'PROJECT_DTL', 'PROJECT_DETAILS', 'PROJECT', 'NAME']) || text(entry.PROJECT_NAME) || '—';
  const measurement = plotField(['MEASUREMENT', 'MEASURE']) || text(entry.MEASUREMENT) || '—';
  const plotArea = plotField(['AREA_SQ_FT', 'AREA_SQFT', 'SQ_FT']) || text(entry.AREA_SQ_FT);
  const plotRate = plotField(['RATE', 'PLOT_RATE']) || text(entry.RATE);
  const payAmount = plotField(['PAY_AMT', 'PAY_AMOUNT', 'PAYMENT_AMOUNT', 'TOTAL_COST', 'TOTAL_AMT', 'TOTAL_AMOUNT', 'PLOT_COST', 'PLOT_AMOUNT', 'COST']) || text(entry.PAY_AMT || entry.AGGR_AMT || entry.TOTAL_COST);
  const calculatedPayAmount = Number.isFinite(Number(plotArea) * Number(plotRate)) && plotArea && plotRate
    ? String(Number((Number(plotArea) * Number(plotRate)).toFixed(2)))
    : '';
  async function showTeam(event) {
    event.preventDefault();
    if (loading || saving || !canEdit) return;
    if (!memberCode || !executives.some(item => text(item.MEMB_CODE).trim() === memberCode)) { setError('Please select a valid executive.'); return; }
    setLoading(true); setError(''); setRows([]); setLoaded(false);
    try {
      const data = await getAgreementExecutivePageData(effectiveCpCode, text(entry.SRNO), memberCode, 'Y');
      const hierarchy = (Array.isArray(data?.rows) ? data.rows : []).map(normalize);
      setRows(hierarchy); setLoaded(hierarchy.length > 0);
      if (!hierarchy.length) setError('No hierarchy rows returned for this executive.');
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }
  function setTaken(index, value) {
    if (!canEdit) return;
    setRows(current => current.map((row, rowIndex) => rowIndex === index ? { ...row, TAKEN: value } : row));
  }
  const totals = rows.reduce((acc, row) => ({ commission: acc.commission + (Number(row.COMMPER) || 0), taken: acc.taken + (Number(row.TAKEN) || 0) }), { commission: 0, taken: 0 });
  async function submit() {
    if (isCancelled) return;
    if (!canEdit || loading || saving || !loaded || !rows.length || !memberCode) { setError('Select an executive and load the team before updating.'); return; }
    const invalid = rows.some(row => row.TTYPE === 'M' && (!Number.isFinite(Number(row.TAKEN)) || Number(row.TAKEN) < 0));
    if (invalid) { setError('Enter valid non-negative commission amounts.'); return; }
    const option = executives.find(item => text(item.MEMB_CODE).trim() === memberCode);
    if (!option) { setError('Please select a valid executive.'); return; }
    if (!await confirmAction(`Update executive assignment to ${text(option?.CUST_DTL || option?.MEMB_NAME || memberCode)}?`, { confirmButtonText: 'Yes, Update' })) return;
    setSaving(true); setError('');
    const closeLoading = showLoadingAlert('Updating executive assignment...');
    try {
      const result = await saveAgreementExecutive({
        CPCODE: effectiveCpCode, SCOPE_CPCODE: text(cpCode).trim(), SRNO: text(entry.SRNO), EXECTIVE_CODE: memberCode,
        Rows: rows.map(row => ({ SRNO: text(row.SRNO), MEMB_CODE: text(row.MEMB_CODE), COMMPER: text(row.COMMPER), TAKEN: text(row.TAKEN), TTYPE: text(row.TTYPE) }))
      });
      onUpdated(result.message || 'Executive updated successfully.');
    } catch (err) { setError(err.message); }
    finally { closeLoading(); setSaving(false); }
  }
  return <ModalFrame title="Edit Executive Assignment" onClose={onClose} size="modal-xl" danger={isCancelled} fullHeight>
    <div className="modal-body executive-assignment-view">
      <style>{`
        .executive-assignment-view .executive-summary-card{border:1px solid var(--bs-border-color,#e9ebec);border-left:4px solid var(--vz-primary,#405189);border-radius:7px;padding:8px 10px;background:var(--bs-body-bg,#fff)}
        .executive-assignment-view .executive-summary-card.executive-summary-cancelled{border:1px solid #f06548;border-left:4px solid #f06548}
        .executive-assignment-view .executive-summary-grid{display:grid;grid-template-columns:minmax(0,2.5fr) minmax(0,.65fr) minmax(0,1.2fr) minmax(0,1.15fr) minmax(0,1.65fr);gap:12px;align-items:center}
        .executive-assignment-view .executive-summary-customer{display:flex;align-items:center;gap:10px;border-right:1px solid var(--bs-border-color,#e9ebec);padding-right:10px;min-width:0}
        .executive-assignment-view .executive-summary-icon{width:42px;height:42px;flex:0 0 42px;display:grid;place-items:center;border-radius:7px;font-size:22px}
        .executive-assignment-view .executive-summary-label{font-size:10px;letter-spacing:.35px;text-transform:uppercase;margin-bottom:3px;line-height:1.3}
        .executive-assignment-view .executive-summary-value{font-size:14px;font-weight:600;overflow-wrap:anywhere;line-height:1.4}
        .executive-assignment-view .executive-summary-payment{border-radius:5px;padding:7px 12px;min-width:0}
        .executive-assignment-view .executive-summary-amount{font-size:20px;font-weight:700;line-height:1.25;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
        @media(max-width:1199.98px){.executive-assignment-view .executive-summary-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.executive-assignment-view .executive-summary-customer{grid-column:span 2;border-right:0}.executive-assignment-view .executive-summary-payment{grid-column:3;grid-row:1}}
        @media(max-width:575.98px){.executive-assignment-view .executive-summary-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.executive-assignment-view .executive-summary-customer,.executive-assignment-view .executive-summary-payment{grid-column:1/-1;grid-row:auto}}
        .executive-assignment-view{max-height:none!important;overflow:visible!important;flex:0 0 auto}
        .executive-assignment-view .executive-table-wrap{max-height:none!important;height:auto;overflow-x:auto;overflow-y:hidden;isolation:isolate}
        .executive-assignment-view .executive-table{min-width:690px;margin-bottom:0}
        .executive-assignment-view .executive-table thead th{position:static;background:var(--bs-tertiary-bg,var(--vz-light,#f3f6f9));white-space:nowrap;font-weight:600;padding:.4rem .55rem}
        .executive-assignment-view .executive-table tbody td{padding:.25rem .55rem;vertical-align:middle}
        .executive-assignment-view .executive-taken-input{width:100%;min-width:100px;max-width:145px;margin-left:auto}
        .executive-assignment-view .executive-taken-input input{text-align:right;min-width:0;font-variant-numeric:tabular-nums}
        .executive-assignment-view .executive-taken-input .input-group-text{padding:.2rem .5rem}
      `}</style>
      {error && <div className="alert alert-danger d-flex align-items-center gap-2 py-2" role="alert"><i className="ri-error-warning-line fs-16" aria-hidden="true"/><span>{error}</span></div>}
      <section className={`executive-summary-card mb-3 ${isCancelled ? 'executive-summary-cancelled' : ''}`} aria-label="Customer and plot details">
        {plotDetailsLoading ? <div className="small text-muted"><span className="spinner-border spinner-border-sm me-2" role="status"/>Loading customer and plot details...</div> : plotDetailsError ? <div className="alert alert-danger py-1 mb-0" role="alert">Unable to load plot details: {plotDetailsError}</div> : <div className="executive-summary-grid">
          <div className="executive-summary-customer"><div className={`executive-summary-icon ${isCancelled ? 'bg-danger-subtle text-danger' : 'bg-primary-subtle text-primary'}`}><i className="ri-user-3-line" aria-hidden="true"/></div><div style={{minWidth:0}}><div className="executive-summary-label text-muted">Customer</div><div className="fw-semibold text-break" style={{fontSize:13}}>{plotName}</div><div className="d-flex align-items-center flex-wrap gap-2 mt-1 small"><span className="text-nowrap"><i className="ri-phone-line me-1 text-muted" aria-hidden="true"/>{plotMobile}</span>{plotStatus && <span className={`badge bg-${plotStatusTone}-subtle text-${plotStatusTone}`}>{plotStatus}</span>}</div></div></div>
          <div><div className="executive-summary-label text-muted">Plot No.</div><div className="executive-summary-value">{plotNumber}</div></div>
          <div><div className="executive-summary-label text-muted">Project</div><div className="executive-summary-value">{plotProject}</div></div>
          <div><div className="executive-summary-label text-muted">Measurement</div><div className="executive-summary-value">{measurement.replace(/\s*[xX*]\s*/g, ' × ')}</div></div>
          <div className={`executive-summary-payment ${isCancelled ? 'bg-danger-subtle' : 'bg-primary-subtle'}`}><div className={`executive-summary-label ${isCancelled ? 'text-danger' : 'text-primary'}`}>Pay Amount</div><div className={`executive-summary-amount ${isCancelled ? 'text-danger' : 'text-primary'}`}>{(() => { const amount = payAmount || (plotArea && plotRate ? calculatedPayAmount : ''); const numeric = Number(text(amount).replace(/,/g, '').trim()); return !text(amount).trim() ? '—' : Number.isFinite(numeric) ? `₹${numeric.toLocaleString('en-IN', {maximumFractionDigits:2})}` : amount; })()}</div>{plotArea && plotRate && <div className="small text-muted">{plotArea} × {plotRate}</div>}</div>
        </div>}
      </section>
      {isCancelled && <div className="alert alert-danger py-2 mb-3" role="status"><i className="ri-lock-line me-1" aria-hidden="true"/>Cancelled agreement. Executive assignment is view only.</div>}
      <div className="border rounded-3 p-3 mb-3">
        <form className="row align-items-end g-3" onSubmit={showTeam}>
          <div className="col-12 col-md-9"><SearchableSelect id="agreement-executive-select" label="Select Executive *" options={executives.map(row => ({ value: text(row.MEMB_CODE).trim(), label: text(row.CUST_DTL || row.MEMB_NAME || row.MEMB_CODE) }))} value={memberCode} onChange={value => { setMemberCode(text(value).trim()); setRows([]); setLoaded(false); setError(''); }} disabled={loading || saving || !canEdit} placeholder="Select Executive" /></div>
          <div className="col-12 col-md-3 d-grid"><button className="btn btn-primary" type="submit" disabled={loading || saving || !canEdit || !memberCode}><i className="ri-team-line me-1" aria-hidden="true"/>{loading ? 'Loading...' : 'Show Team'}</button></div>
        </form>
      </div>
      {loading && <div className="text-center py-4"><div className="spinner-border spinner-border-sm text-primary me-2" role="status" />Loading hierarchy...</div>}
      {!loading && <>
        <section className="border rounded-3 overflow-hidden">
          <div className="bg-light-subtle d-flex align-items-center justify-content-between flex-wrap gap-2 px-3 py-2 border-bottom">
            <h6 className="mb-0"><i className="ri-node-tree me-2 text-primary" aria-hidden="true"/>Executive Hierarchy</h6>
            <span className="text-muted small">{rows.length} {rows.length === 1 ? 'entry' : 'entries'}</span>
          </div>
          <div className="table-responsive executive-table-wrap">
            <table className="table table-bordered table-striped table-hover table-sm align-middle executive-table">
              <thead className="table-light"><tr><th className="text-center" scope="col" style={{width:65}}>Sr/No</th><th scope="col">Username</th><th scope="col">Executive</th><th className="text-center" scope="col">Total Plot Sale</th><th className="text-end" scope="col">Commission %</th><th className="text-end" scope="col" style={{width:160}}>Taken %</th></tr></thead>
              <tbody>{rows.map((row, index) => <tr key={`${row.SRNO}-${row.MEMB_CODE}-${index}`}>
                <td className="text-center text-muted">{text(row.SRNO)}</td>
                <td className="text-nowrap"><span className="text-muted fw-medium">{text(row.USERNAME)}</span></td>
                <td className="fw-medium">{text(row.MEMB_NAME)}</td>
                <td className="text-center">{text(row.TOTAL_PLOT_SALE)}</td>
                <td className="text-end text-nowrap fw-medium">{text(row.COMMPER)}{text(row.COMMPER) !== '' ? '%' : ''}</td>
                <td><div className="input-group input-group-sm executive-taken-input"><input className="form-control form-control-sm" type="number" min="0" step="any" value={text(row.TAKEN)} disabled={!canEdit || saving || row.TTYPE !== 'M'} onChange={event => setTaken(index, event.target.value)} aria-label={`Taken percent for ${text(row.MEMB_NAME)}`} /><span className="input-group-text">%</span></div></td>
              </tr>)}{!rows.length && <tr><td colSpan="6" className="text-center text-muted py-5"><i className="ri-team-line fs-24 d-block mb-2" aria-hidden="true"/>{loaded ? 'No hierarchy rows returned for this executive.' : 'Select an executive and show the hierarchy.'}</td></tr>}</tbody>
            </table>
          </div>
          {rows.length > 0 && <div className="d-flex align-items-center justify-content-end gap-2 border-top px-3 py-2 bg-light-subtle"><span className="text-muted small">Total Taken</span><span className="fw-semibold text-success">{totals.taken.toFixed(2)}%</span></div>}
        </section>
      </>}
    </div>
    <div className="modal-footer"><button type="button" className="btn btn-light" onClick={onClose}>Close</button>{canEdit && memberCode && loaded && <button type="button" className="btn btn-primary" onClick={submit} disabled={loading || saving}><i className="ri-save-line me-1" aria-hidden="true"/>{saving ? 'Saving...' : 'Update Assignment'}</button>}</div>
  </ModalFrame>;
}

const str = v => String(v ?? '');
const html = v => str(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safe = v => typeof v === 'number' ? String(v) : (/^[\s\u0000-\u001f\uFEFF]*[=+@-]|^[\t\r\n]/.test(str(v)) ? "'" : '') + str(v);
function companyName(selection, code) {
  const selected = selection?.selected || {};
  const name = code === '0' ? import.meta.env.VITE_PROJECT_NAME : [selected.name, selected.companyName, selected.COMPANY_NAME, selected.CPNAME, selected.cpName, selected.label, selected.NAME].find(v => str(v).trim() && !/^all\s+compan/i.test(str(v).trim()));
  if (!str(name).trim() || /^all\s+compan/i.test(str(name).trim())) throw new Error('Company name is unavailable in the current selection.');
  return str(name).trim();
}
function brandedDownload(data, filename, type) {
  const href=URL.createObjectURL(new Blob([data],{type})); const a=document.createElement('a'); a.href=href;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),1000);
}
async function exportBranded(type, {company,title,filters,headers,records,totals,numeric=[]}) {
  const date=new Date().toLocaleDateString('en-GB');
  const meta=[[company],[title],[`Filters: ${filters}`],[`Generated: ${date} | Records: ${records.length}`]];
  const data=[...meta,headers,...records,...(totals?[totals]:[])];
  const widths=headers.map((h,i)=>Math.min(38,Math.max(10,str(h).length+2,...records.slice(0,200).map(r=>str(r[i]).length+2))));
  const landscape=widths.reduce((a,b)=>a+b,0)>105;
  const filename=`${company}-${title}`.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_');
  if(type==='Copy') { const content=data.map(r=>r.map(v=>safe(v).replace(/[\t\r\n]/g,' ')).join('\t')).join('\n'); try { await navigator.clipboard.writeText(content); } catch { const input=document.createElement('textarea'); input.value=content; input.style.cssText='position:fixed;left:-9999px'; document.body.append(input); try { input.select(); if(!document.execCommand('copy')) throw new Error('Clipboard access denied.'); } finally { input.remove(); } } return; }
  if(type==='Export CSV') return brandedDownload('\uFEFF'+data.map(r=>r.map(v=>'"'+safe(v).replace(/"/g,'""')+'"').join(',')).join('\r\n'),filename+'.csv','text/csv;charset=utf-8');
  if(type==='Excel') {
    const {default: ExcelJS}=await import('exceljs'); const book=new ExcelJS.Workbook();const sheet=book.addWorksheet('Report',{pageSetup:{paperSize:9,orientation:landscape?'landscape':'portrait',fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:'5:5'}});
    sheet.addRows(data); sheet.eachRow(r=>{r.alignment={vertical:"middle",wrapText:true};}); sheet.autoFilter={from:{row:5,column:1},to:{row:5,column:headers.length}}; widths.forEach((w,i)=>sheet.getColumn(i+1).width=w);
    for(let i=1;i<=4;i++){sheet.mergeCells(i,1,i,headers.length);sheet.getRow(i).font={bold:i<=2,size:i===1?18:12};}
    sheet.getRow(5).font={bold:true,color:{argb:'FFFFFFFF'}};sheet.getRow(5).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF405189'}};
    for(let i=5;i<=sheet.rowCount;i++) for(let j=1;j<=headers.length;j++){const c=sheet.getCell(i,j);c.border={top:{style:'thin',color:{argb:'FFDDE2E8'}},bottom:{style:'thin',color:{argb:'FFDDE2E8'}},left:{style:'thin',color:{argb:'FFDDE2E8'}},right:{style:'thin',color:{argb:'FFDDE2E8'}}};if(i>5&&numeric.includes(j-1)&&typeof c.value==='number')c.numFmt='#,##0.######';}
    if(totals)sheet.getRow(sheet.rowCount).font={bold:true};sheet.views=[{state:'frozen',ySplit:5}];return brandedDownload(await book.xlsx.writeBuffer(),filename+'.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  }
  const win=window.open('','_blank');if(!win)throw new Error('Allow pop-ups to print the report.');win.opener=null;
  const font=Math.min(44,Math.max(5,(landscape?650:440)/Math.max(1,company.length)));
  const row=(r,tag='td')=>'<tr>'+r.map((v,i)=>`<${tag} ${numeric.includes(i)?'class="num"':''}>${html(typeof v==='number'?v.toLocaleString('en-IN',{maximumFractionDigits:6}):v)}</${tag}>`).join('')+'</tr>';
  win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${html(title)}</title><style>@page{size:A4 ${landscape?'landscape':'portrait'};margin:12mm}body{font:11px Arial;margin:0;color:#222}h1{font-size:20px;margin:0}h2{font-size:15px}table{width:100%;border-collapse:collapse;table-layout:fixed}th,td{border:1px solid #bbb;padding:4px;overflow-wrap:anywhere}th{background:#eef1f5}thead{display:table-header-group}tr{break-inside:avoid;page-break-inside:avoid}.num{text-align:right}.marks{display:none}@media print{.marks{display:block;position:fixed;inset:0;pointer-events:none;z-index:10}.mark{position:absolute;left:50%;transform:translate(-50%,-50%) rotate(-30deg);white-space:nowrap;color:#000;opacity:.07;font:bold ${font}px Arial;print-color-adjust:exact;-webkit-print-color-adjust:exact}}</style></head><body><div class="marks">${[20,50,80].map(y=>`<div class="mark" style="top:${y}%">${html(company)}</div>`).join('')}</div><h1>${html(company)}</h1><h2>${html(title)}</h2><p>${html(meta[2][0])}<br>${html(meta[3][0])}</p><table><thead>${row(headers,'th')}</thead><tbody>${records.map(r=>row(r)).join('')}${totals?row(totals,'th'):''}</tbody></table></body></html>`);win.document.close();win.focus();win.print();
}


export default function CustomerentrymodifyPage({ companySelection, menuList = [] }) {
  const navigate = useNavigate();
  const selectedCompanyCode = text(companySelection?.selected?.code);
  const cpCode = selectedCompanyCode === '0' ? '0' : Number(selectedCompanyCode) > 0 ? selectedCompanyCode : '';
  const pagePermission = getPagePermission(menuList, menuId);
  const { canView, found } = pagePermission;
  const pageTitle = pagePermission.name || 'Customer Entry Modify';
  const canEdit = cpCode !== '0' && pagePermission.canEdit;
  const canEditExecutive = pagePermission.canEdit;
  const customerPagePermission = getPagePermission(menuList, 15);
  const customerPermission = cpCode === '0' ? { ...customerPagePermission, canEdit: false, canDelete: false } : customerPagePermission;
  const [status, setStatus] = useState('N');
  const [projectCode, setProjectCode] = useState('0');
  const [search, setSearch] = useState('');
  const [tableSearch, setTableSearch] = useState('');
  const [filters, setFilters] = useState({ status: 'N', projectCode: '0', search: '' });
  const [projects, setProjects] = useState([]);
  const [loadedReport, setLoadedReport] = useState(null);
  const [sort, setSort] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [error, setError] = useToastState('', 'error');
  const [projectError, setProjectError] = useToastState('', 'error');
  const [refresh, setRefresh] = useState(0);
  const [customerEntry, setCustomerEntry] = useState(null);
  const [plotEntry, setPlotEntry] = useState(null);
  const [assignmentEntry, setAssignmentEntry] = useState(null);
  const [agreementEntry, setAgreementEntry] = useState(null);
  const [notice, setNotice] = useToastState('', 'success');

  const requestKey = JSON.stringify([cpCode, canView, filters, refresh]);
  const rows = canView && cpCode && loadedReport?.key === requestKey ? loadedReport.rows : [];
  useEffect(() => { setAgreementEntry(null); setCustomerEntry(null); setPlotEntry(null); setAssignmentEntry(null); setProjectCode('0'); setFilters(previous => previous.projectCode === '0' ? previous : {...previous, projectCode:'0'}); setProjects([]); }, [cpCode, canView]);

  useEffect(() => {
    const controller = new AbortController();
    if (!cpCode || !canView) return () => controller.abort();
    if (cpCode === '0') { setProjects([]); setProjectError(''); setProjectsLoading(false); return () => controller.abort(); }
    setProjectsLoading(true); setProjectError('');
    getProjectDetails(cpCode, controller.signal)
      .then(result => { if (!controller.signal.aborted) setProjects(result.map(normalize)); })
      .catch(err => { if (!controller.signal.aborted) { setProjects([]); setProjectError(err.message); } })
      .finally(() => { if (!controller.signal.aborted) setProjectsLoading(false); });
    return () => controller.abort();
  }, [cpCode, canView]);

  useEffect(() => {
    const controller = new AbortController();
    if (!cpCode || !canView) return () => controller.abort();
    setLoading(true); setError('');
    getAgreementExecutiveReport(cpCode, filters, controller.signal)
      .then(result => { if (!controller.signal.aborted) { setLoadedReport({key: requestKey, rows: result.map((item,index) => { const row = normalize(item); return { ...row, SRNOXT: text(row.SRNOXT) || String(index + 1), TTYPE: cleanStatus(row.TTYPE) }; })}); setPage(1); } })
      .catch(err => { if (!controller.signal.aborted) { setLoadedReport(null); setError(err.message); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [cpCode, canView, filters, refresh, requestKey]);

  function searchReport(event) {
    event.preventDefault(); setError(''); setPage(1); setTableSearch('');
    setFilters({ status, projectCode, search: search.trim() });
  }
  function updated(message) {
    setNotice(message); setRefresh(value => value + 1);
    setCustomerEntry(null); setAssignmentEntry(null);
  }
  const filteredRows = useMemo(() => {
    const terms = tableSearch.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const matching = rows.filter(row => {
      const searchable = [row.SRNOXT, row.BOOKING_DATE, row.NAME_DTL, row.MOBILE_NO, row.PLOT_NO, row.EXECTIVE, row.TTYPE || 'Agreement', row.REMARK].map(text).join(' ').toLowerCase();
      return terms.every(term => searchable.includes(term));
    });
    if (!sort) return matching;
    const keys = ['SRNOXT','BOOKING_DATE','NAME_DTL','MOBILE_NO','PLOT_NO','EXECTIVE','TTYPE'];
    const key = keys[sort.index];
    const value = row => key === 'BOOKING_DATE' ? displayDate(row[key]) || text(row[key]) : key === 'TTYPE' ? text(row[key]) || 'Agreement' : text(row[key]);
    return [...matching].sort((a,b) => value(a).localeCompare(value(b), 'en-IN', {numeric:true,sensitivity:'base'}) * sort.direction);
  }, [rows, tableSearch, sort]);
  const effectiveSize = pageSize === 'All' ? Math.max(1, filteredRows.length) : pageSize;
  const pageCount = Math.max(1, Math.ceil(filteredRows.length / effectiveSize));
  const currentPage = Math.min(page, pageCount);
  const firstPageNumber = Math.floor((currentPage - 1) / 10) * 10 + 1;
  const lastPageNumber = Math.min(firstPageNumber + 9, pageCount);
  const pageNumbers = Array.from({ length: lastPageNumber - firstPageNumber + 1 }, (_, index) => firstPageNumber + index);
  const visibleRows = filteredRows.slice((currentPage - 1) * effectiveSize, currentPage * effectiveSize);

  const exportDisabled = loading || exporting || !filteredRows.length || loadedReport?.key !== requestKey;
  async function runExport(type) {
    if (exportDisabled || !canView) return;
    setError(''); setNotice(''); setExporting(true);
    try {
      const company = companyName(companySelection, cpCode);
      const project = projects.find(row => text(row.PROJECT_CODE) === filters.projectCode);
      const projectLabel = filters.projectCode === '0' ? 'All Projects' : text(project?.NAME || project?.PROJECT_NAME || filters.projectCode);
      const statusLabel = statuses.find(([value]) => value === filters.status)?.[1] || filters.status;
      const headers = ['Sr/No','Booking/Agreement Date','Customer Name','Plot No','Executive','Agreement Status'];
      const records = filteredRows.map(row => [text(row.SRNOXT),text(row.BOOKING_DATE),text(row.NAME_DTL),text(row.PLOT_NO),text(row.EXECTIVE),text(row.TTYPE) || 'Agreement']);
      await exportBranded(type, {company,title:'Customer Entry Modify',headers,records,filters:`Status: ${statusLabel} | Project: ${projectLabel} | Name/mobile filter: ${filters.search ? 'Applied' : 'None'} | Table search: ${tableSearch.trim() ? 'Applied' : 'None'}`});
      if (type === 'Copy') setNotice(`${records.length} customer entries copied.`);
    } catch (err) { setError(err.message || 'Unable to export report.'); }
    finally { setExporting(false); }
  }
  function changeSort(index) { setSort(previous => ({index,direction:previous?.index === index ? -previous.direction : 1})); setPage(1); }

  if (!cpCode) return <div className="page-content"><div className="container-fluid"><div className="alert alert-warning">Select a company to view customer entries.</div></div></div>;
  return <div className="page-content"><div className="container-fluid">
    <PageHeading
      title={pageTitle}
      subtitle="Review customer entries and update executive assignments."
      onRefresh={() => setRefresh(value => value + 1)}
      refreshing={loading}
      actions={canEdit && <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate('/customercreation')}><i className="ri-add-line me-1"/>Add Entry</button>}
    />
    <div className="cem-report-page"><style>{`
      .cem-report-page > .card{margin-bottom:12px;border:1px solid var(--bs-border-color,#e9ebec);border-radius:6px}
      .cem-report-page > .cem-filter-card{margin-top:0}
      .cem-report-page > .card > .card-body{padding:12px 15px}
      .cem-report-page > .card > .card-header{padding:12px 15px;background:var(--vz-card-bg,var(--bs-body-bg,#fff))}
      .cem-report-page .customer-entry-filters .form-label,.cem-report-page .customer-entry-filters label{display:block;font-size:12px;font-weight:500;margin-bottom:4px;line-height:1.4}
      .cem-report-page .customer-entry-filters .customer-filter-select button[aria-expanded],.cem-report-page .customer-entry-filters .customer-filter-select button[aria-haspopup],.cem-report-page .customer-entry-filters .customer-filter-select .dropdown-toggle,.cem-report-page .customer-entry-filters .customer-filter-select .form-select,.cem-report-page .customer-entry-filters #customer-entry-search,.cem-report-page .customer-entry-filters .customer-filter-submit{height:34px;min-height:34px;font-size:13px;box-sizing:border-box}
      .cem-report-page .customer-filter-submit{width:100%;min-width:44px}
      .cem-report-page .customer-entry-action{display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;width:30px;height:30px;padding:0;line-height:1;font-size:16px}
      .cem-report-page .cem-table th,.cem-report-page .cem-table td{padding:7px 9px;font-size:12px;vertical-align:middle}
      .cem-report-page .cem-table th,.cem-report-page .cem-table td:nth-child(2),.cem-report-page .cem-table td:nth-child(4){white-space:nowrap}
      .cem-report-page .cem-table td:nth-child(3){min-width:170px}
      .cem-report-page .cem-table td:nth-child(6){min-width:130px}
      .cem-report-page .cem-table .btn-sm{font-size:12px}
      .cem-report-page .cem-table .customer-entry-action{font-size:16px}
      .cem-report-page .pagination .page-link{min-width:30px;text-align:center}
      @media(max-width:767.98px){.cem-report-page > .cem-filter-card{margin-top:0}.cem-report-page > .card > .card-body{padding:10px}.cem-report-page .cem-table-search{width:100%!important}}
    `}</style>
    
    {!canView && <div className="alert alert-warning">{!found ? `Customer Entry Modify (menu ID ${menuId}) is not present in your login menu.` : 'You do not have permission to view customer entries.'}</div>}
    {projectError && <div className="alert alert-danger" role="alert">{projectError}</div>}
    {error && <div className="alert alert-danger" role="alert">{error}<button type="button" className="btn btn-sm btn-outline-danger ms-2" onClick={() => setRefresh(value => value + 1)} disabled={loading}>Retry</button></div>}
    {canView && <><section className="card cem-filter-card"><div className="card-body"><form onSubmit={searchReport} className="customer-entry-filters"><div className="row align-items-end g-2">
      <div className="col-12 col-md-6 col-lg-3 customer-filter-select"><SearchableSelect id="customer-entry-status" label="Status" options={statuses.map(([value, label]) => ({ value, label }))} value={status} onChange={setStatus} placeholder="Select Status" /></div>
      <div className="col-12 col-md-6 col-lg-3 customer-filter-select"><SearchableSelect id="customer-entry-project" label="Select Project" options={[{ value: '0', label: 'All Projects' }, ...projects.map((project, index) => ({ value: text(project.PROJECT_CODE || index), label: text(project.NAME || project.PROJECT_NAME || project.PROJECT_CODE) }))]} value={projectCode} onChange={setProjectCode} disabled={projectsLoading} placeholder="All Projects" /></div>
      <div className="col-9 col-md-10 col-lg-5"><label className="form-label" htmlFor="customer-entry-search">Search By Name/Mobile</label><input id="customer-entry-search" className="form-control form-control-sm" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search by customer name or mobile" maxLength={100} /></div>
      <div className="col-3 col-md-2 col-lg-1 d-grid"><button className="btn btn-primary btn-sm customer-filter-submit" type="submit" title="Search" aria-label="Search" disabled={loading}><i className={loading ? 'ri-loader-4-line' : 'ri-search-line'} aria-hidden="true" /></button></div>
    </div></form></div></section>
    <section className="card"><div className="card-header d-flex align-items-center flex-wrap gap-2"><h5 className="card-title mb-0 flex-grow-1"><i className="ri-file-list-3-line text-primary me-2" aria-hidden="true"/>Customer Entry Modify <span className="text-muted fs-12 fw-normal">({filteredRows.length} records)</span></h5><div className="d-flex gap-2 flex-wrap"><button type="button" className="btn btn-soft-primary btn-sm" title="Refresh" aria-label="Refresh" onClick={() => setRefresh(value => value + 1)} disabled={loading}><i className="ri-refresh-line" aria-hidden="true"/></button><button type="button" className="btn btn-soft-secondary btn-sm" onClick={() => runExport('Copy')} disabled={exportDisabled}><i className="ri-file-copy-line me-1"/>Copy</button><button type="button" className="btn btn-soft-success btn-sm" onClick={() => runExport('Excel')} disabled={exportDisabled}><i className="ri-file-excel-2-line me-1"/>Excel</button><button type="button" className="btn btn-soft-secondary btn-sm" onClick={() => runExport('Export CSV')} disabled={exportDisabled}>Export CSV</button><button type="button" className="btn btn-soft-primary btn-sm" onClick={() => runExport('Print')} disabled={exportDisabled}><i className="ri-printer-line me-1"/>Print</button></div></div>
      <div className="card-body"><div className="d-flex align-items-center justify-content-between flex-wrap gap-3 mb-3">
        <div className="d-flex align-items-center flex-wrap gap-3">
          <div className="position-relative cem-table-search" style={{width:'260px',maxWidth:'100%'}}><i className="ri-search-line position-absolute text-muted" style={{left:10,top:'50%',transform:'translateY(-50%)',pointerEvents:'none'}} aria-hidden="true"/><input type="search" className="form-control form-control-sm" style={{paddingLeft:32}} aria-label="Search customer table" placeholder="Search table..." value={tableSearch} onChange={event => { setTableSearch(event.target.value); setPage(1); }}/></div>
          <div className="d-flex align-items-center gap-2 flex-shrink-0"><label className="small text-muted text-nowrap mb-0" htmlFor="customer-entry-page-size">Rows per page</label><select id="customer-entry-page-size" className="form-select form-select-sm w-auto" style={{minWidth:75}} value={pageSize} onChange={event => { setPageSize(event.target.value === 'All' ? 'All' : Number(event.target.value)); setPage(1); }}>{[10, 25, 50, 100, 'All'].map(size => <option key={size} value={size}>{size}</option>)}</select></div>
        </div><span className="small text-muted text-nowrap">Showing {filteredRows.length ? (currentPage - 1) * effectiveSize + 1 : 0}–{Math.min(currentPage * effectiveSize, filteredRows.length)} of {filteredRows.length} entries{filteredRows.length !== rows.length ? ` (filtered from ${rows.length})` : ''}</span>
      </div><div className="table-responsive"><table className="table table-sm table-bordered table-striped table-hover align-middle mb-0 cem-table"><thead className="table-light"><tr>{['Sr/No','Booking/Agreement Date','Customer','Mobile No','Plot No','Executive','Agreement'].map((label,index) => <th key={label} scope="col" aria-sort={sort?.index === index ? (sort.direction === 1 ? 'ascending' : 'descending') : 'none'}><button type="button" className="btn btn-link text-reset p-0 text-decoration-none fw-semibold" style={{fontSize:'inherit'}} onClick={() => changeSort(index)}>{label} <i className={sort?.index === index ? (sort.direction === 1 ? 'ri-arrow-up-line' : 'ri-arrow-down-line') : 'ri-arrow-up-down-line'} aria-hidden="true"/></button></th>)}<th scope="col">Modify</th></tr></thead><tbody>
        {visibleRows.map((row, index) => <tr key={`${row.SRNO || row.CUST_CODE || index}`}><td>{text(row.SRNOXT) || ((currentPage - 1) * effectiveSize + index + 1)}</td><td>{text(row.BOOKING_DATE)}</td><td><div className="d-flex align-items-center justify-content-between gap-2"><span>{text(row.NAME_DTL)}</span>{customerPermission.canView && <button type="button" className="btn btn-soft-success btn-sm customer-entry-action" title="Customer Details" aria-label="Customer Details" onClick={() => setCustomerEntry(row)}><i className="ri-user-3-line" aria-hidden="true" /></button>}</div></td><td>{text(row.MOBILE_NO)}</td><td><div className="d-flex align-items-center justify-content-between gap-2"><span>{text(row.PLOT_NO)}</span><button type="button" className="btn btn-soft-info btn-sm customer-entry-action" title="Plot Details" aria-label="Plot Details" onClick={() => setPlotEntry(row)}><i className="ri-map-pin-line" aria-hidden="true" /></button></div></td><td><div className="d-flex align-items-center justify-content-between gap-2"><span>{text(row.EXECTIVE)}</span>{canEditExecutive && <button type="button" className="btn btn-soft-warning btn-sm customer-entry-action" title="Edit Executive" aria-label="Edit Executive" onClick={() => setAssignmentEntry(row)}><i className="ri-user-settings-line" aria-hidden="true" /></button>}</div></td><td>{row.TTYPE === 'Cancelled(Customer)' || row.TTYPE === 'Cancelled(Own)' ? <><span className="badge bg-danger">{text(row.TTYPE)}</span>{row.REMARK && <div className="small">{text(row.REMARK)}</div>}</> : <button type="button" className={`btn btn-sm ${row.TTYPE === 'Token' ? 'btn-success' : 'btn-primary'}`} title="View Agreement" aria-label="View Agreement" disabled={!text(row.SRNO).trim()} onClick={() => setAgreementEntry({ SRNO: text(row.SRNO).trim(), TTYPE: agreementFormatType(row.TTYPE), CPCODE: rowCompanyCode(row) || cpCode })}><i className="ri-file-text-line me-1" aria-hidden="true"/>{agreementFormatType(row.TTYPE)}</button>}</td><td>{canEdit ? <button type="button" className={`btn btn-sm ${row.TTYPE === 'Token' ? 'btn-success' : 'btn-primary'}`} onClick={() => { const transfer = { srno: text(row.SRNO), saleType: text(row.TTYPE) }; try { sessionStorage.setItem('customercreation-edit', JSON.stringify({ ...transfer, key: 'pending', savedAt: Date.now() })); } catch { } navigate('/customercreation', { state: transfer }); }}>{row.TTYPE === 'Token' ? 'Modify Token' : 'Modify'}</button> : <span className="text-muted">View Only</span>}</td></tr>)}
        {!filteredRows.length && <tr><td colSpan="8" className="text-center text-muted py-4">{loading ? 'Loading customer entries...' : tableSearch.trim() ? 'No matching customer entries found.' : 'No customer entries found.'}</td></tr>}
      </tbody></table></div><nav className="d-flex justify-content-end mt-3" aria-label="Customer entry pages"><ul className="pagination pagination-sm flex-wrap mb-0">
        <li className={`page-item ${currentPage <= 1 ? 'disabled' : ''}`}><button type="button" className="page-link" onClick={() => setPage(1)} disabled={currentPage <= 1}>First</button></li>
        <li className={`page-item ${currentPage <= 1 ? 'disabled' : ''}`}><button type="button" className="page-link" onClick={() => setPage(currentPage - 1)} disabled={currentPage <= 1}>Prev</button></li>
        {firstPageNumber > 1 && <li className="page-item"><button type="button" className="page-link" onClick={() => setPage(firstPageNumber - 1)} aria-label="Previous 10 pages">…</button></li>}
        {pageNumbers.map(number => <li key={number} className={`page-item ${currentPage === number ? 'active' : ''}`}><button type="button" className="page-link" aria-current={currentPage === number ? 'page' : undefined} onClick={() => setPage(number)}>{number}</button></li>)}
        {lastPageNumber < pageCount && <li className="page-item"><button type="button" className="page-link" onClick={() => setPage(lastPageNumber + 1)} aria-label="Next 10 pages">…</button></li>}
        <li className={`page-item ${currentPage >= pageCount ? 'disabled' : ''}`}><button type="button" className="page-link" onClick={() => setPage(currentPage + 1)} disabled={currentPage >= pageCount}>Next</button></li>
        <li className={`page-item ${currentPage >= pageCount ? 'disabled' : ''}`}><button type="button" className="page-link" onClick={() => setPage(pageCount)} disabled={currentPage >= pageCount}>Last</button></li>
      </ul></nav></div>
    </section></>}
    </div>
    <CustomerDetailsModal cpCode={cpCode} entry={canView && loadedReport?.key === requestKey ? customerEntry : null} permission={customerPermission} onClose={() => setCustomerEntry(null)} onUpdated={updated} />
    <PlotDetailsModal cpCode={cpCode} entry={canView && loadedReport?.key === requestKey ? plotEntry : null} onClose={() => setPlotEntry(null)} />
    <ExecutiveAssignmentModal cpCode={cpCode} entry={canView && loadedReport?.key === requestKey ? assignmentEntry : null} canEdit={canEditExecutive} onClose={() => setAssignmentEntry(null)} onUpdated={updated} />
    {agreementEntry && canView && cpCode && agreementEntry.CPCODE === cpCode && createPortal(<div className="cem-agreement-preview"><style>{`
      .cem-agreement-preview .modal{overflow-y:auto!important;overflow-x:hidden!important;overscroll-behavior:contain}
      .cem-agreement-preview .modal-dialog{width:75%!important;max-width:1140px!important;margin:28px auto!important;height:auto!important;max-height:none!important;min-height:0!important;display:block!important;align-items:flex-start}
      .cem-agreement-preview .modal-content{height:auto!important;max-height:none!important;overflow:visible!important;border:0;border-radius:6px;box-shadow:0 .5rem 1.5rem rgba(0,0,0,.15);display:flex;flex-direction:column}
      .cem-agreement-preview .modal-header{background:#d7ebf5;color:#495057;border-bottom:0;align-items:center;flex-shrink:0;padding:16px}
      .cem-agreement-preview .modal-header .btn-close{margin-top:0;margin-bottom:0}
      .cem-agreement-preview .modal-body{height:auto!important;max-height:none!important;overflow:visible!important;flex:0 0 auto}
      .cem-agreement-preview .modal-footer{flex-shrink:0;border-top:0}
      @media(max-width:767.98px){.cem-agreement-preview .modal-dialog{width:calc(100% - 24px)!important;margin:12px auto!important}}
    `}</style><AggrementFormat key={`${cpCode}-${agreementEntry.SRNO}-${agreementEntry.TTYPE}`} cpCode={cpCode} srno={agreementEntry.SRNO} formatType={agreementEntry.TTYPE} onClose={() => setAgreementEntry(null)} /></div>, document.body)}
  </div></div>;
}
