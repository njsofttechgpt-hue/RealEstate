import React, { useEffect, useMemo, useState } from 'react';
import { useToastState } from '../utils/toastState.js';
import { useLocation, useNavigate } from 'react-router-dom';
import SearchableSelect from '../components/SearchableSelect.jsx';
import { confirmAction, showLoadingAlert } from '../utils/confirmation.js';
import { getPagePermission } from '../services/pagePermission.js';
import {
  checkCustomerCreationMobile, getCustomerCreationCustomer, getCustomerCreationPageData,
  getCustomerCreationPlotDetails, getCustomerCreationPlots, getCustomerCreationSaleOrder,
  saveCustomerCreationCustomer, saveCustomerCreationSaleOrder, getProjectDetails, url
} from '../services/sacchidanandApi.js';

export const menuId = 14;
const text = value => value == null ? '' : String(value);
const normalize = row => Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key.toUpperCase(), value]));
const initialSaleForm = () => ({ SRNO: '0', TOKEN_SRNO: '0', TokenType: '', CUST_CODE: '', BRANCH_CODE: '', PROJECT_CODE: '', PLOT_NO: '', PURCHASE_CODE: '', TOKEN_EXPIRED_DATE: '', BOOKING_DATE: '', AGREEMENT_DATE: '', EMI_START_DATE: '', ACTUAL_RATE: '0', SALE_RATE: '0', PAY_AMOUNT: '0', MEMB_CODE: '0', PAY_BY: 'Bank', CHEQUE_DATE: '', UTR_NO: '', RECEIPT_NO: '', REMARK: '' });
const initialCustomer = () => ({ CUST_CODESRNO: '', TITLE_CODE: '', FIRST_NAME: '', MIDDLE_NAME: '', LAST_NAME: '', MOBILE_NO: '', OPTION_CONTACT_NO: '', EMAIL: '', AGE: '', DOB: '', OCCUPATION_CODE: '', STATE: '', CITY: '', PINCODE: '', ADDRESS: '', PAN_CARD_NO: '', AADHAR_NO: '', NOMINEE_NAME: '', NOMINEE_DOB: '', NOMINEE_AGE: '', NOMINEE_AADHAR: '', NOMINEE_RELATION: '', NOMINEE_PAN: '', PAN_CARD_IMG: '', AADHAR_IMG: '' });
// Dates remain editable text in DD/MM/YYYY; API receives the same format.
const dateParts = value => {
  const raw = text(value).trim();
  const iso = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:$|[T\s])/);
  const local = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  const digits = raw.match(/^(\d{2})(\d{2})(\d{4})$/);
  const match = local || digits;
  if (!iso && !match) return null;
  const [year, month, day] = (iso ? [iso[1], iso[2], iso[3]] : [match[3], match[2], match[1]]).map(Number);
  if (year < 1 || year > 9999 || month < 1 || month > 12 || day < 1) return null;
  const date = new Date(0); date.setFullYear(year, month - 1, day); date.setHours(12, 0, 0, 0);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return { year, month, day };
};
const two = value => String(value).padStart(2, '0');
const dateInput = value => {
  const parts = dateParts(value);
  return parts ? `${two(parts.day)}/${two(parts.month)}/${String(parts.year).padStart(4, '0')}` : '';
};
const dateForApi = value => dateInput(value);
const dateIso = value => {
  const parts = dateParts(value);
  return parts ? `${String(parts.year).padStart(4, '0')}-${two(parts.month)}-${two(parts.day)}` : '';
};
const addMonth = value => {
  const parts = dateParts(value);
  if (!parts) return '';
  const date = new Date(0); date.setFullYear(parts.year, parts.month, 1); date.setHours(12, 0, 0, 0);
  const last = new Date(date.getTime()); last.setMonth(last.getMonth() + 1, 0);
  date.setDate(Math.min(parts.day, last.getDate()));
  if (date.getFullYear() > 9999) return '';
  return `${two(date.getDate())}/${two(date.getMonth() + 1)}/${String(date.getFullYear()).padStart(4, '0')}`;
};
function EditableDate({ id, value, onChange, disabled }) {
  const invalid = Boolean(text(value).trim()) && !dateParts(value);
  return <div className="cc-date-control input-group input-group-sm">
    <input id={id} className={`form-control${invalid && text(value).length >= 10 ? ' is-invalid' : ''}`} type="text" inputMode="numeric" autoComplete="off" placeholder="DD/MM/YYYY" maxLength={10} value={value || ''} disabled={disabled} onChange={event => onChange(event.target.value)} onBlur={() => { const formatted = dateInput(value); if (formatted && formatted !== value) onChange(formatted); }} />
    <span className="cc-date-picker input-group-text position-relative" title="Open calendar"><i className="ri-calendar-line" aria-hidden="true"/><input type="date" aria-label={`Calendar for ${id.replace(/^cc-/, '').replace(/[-_]/g, ' ')}`} value={dateIso(value)} disabled={disabled} onClick={event => { try { event.currentTarget.showPicker?.(); } catch { } }} onChange={event => onChange(dateInput(event.target.value))}/></span>
  </div>;
}
const creationStyles = `
.cc-creation .cc-page-heading{margin-top:-8px;margin-bottom:8px;min-height:34px}
.cc-creation .cc-page-heading h4{margin-bottom:2px!important;font-size:16px}
.cc-creation .cc-page-heading .small{font-size:12px}
.cc-creation .cc-main-card{margin-bottom:0!important;border:1px solid var(--bs-border-color,#e9ebec);border-radius:6px}
.cc-creation .cc-main-card>.card-header{padding:10px 14px;background:var(--bs-tertiary-bg,var(--vz-light,#f3f6f9))}
.cc-creation .cc-main-card>.card-header .card-title{font-size:14px;font-weight:600}
.cc-creation .cc-main-card>.card-body{padding:12px 14px}
.cc-creation .cc-main-card .mb-3{margin-bottom:10px!important}
.cc-creation .form-label,.cc-customer-dialog .form-label{margin-bottom:4px;font-size:12px;font-weight:500}
.cc-creation .form-control,.cc-creation .form-select,.cc-customer-dialog .form-control,.cc-customer-dialog .form-select{font-size:13px}
.cc-creation .cc-main-card .form-control,.cc-creation .cc-main-card .form-select{min-height:32px}
.cc-creation .cc-data-heading{font-size:11px;text-transform:uppercase;letter-spacing:.04em;font-weight:600;margin:0 0 6px;color:var(--bs-secondary-color,var(--vz-secondary-color,#878a99))}
.cc-creation .cc-value{background:var(--bs-tertiary-bg,var(--vz-light,#f3f6f9));border:1px solid var(--bs-border-color,#e9ebec);border-radius:5px;padding:6px 8px;height:100%;overflow-wrap:anywhere}
.cc-creation .cc-value small{display:block;font-size:11px;color:var(--bs-secondary-color,var(--vz-secondary-color,#878a99));line-height:1.3;margin-bottom:3px}
.cc-creation .cc-value strong{font-size:12px;font-weight:600;line-height:1.4;display:block}
.cc-creation .cc-value-highlight{background:rgba(64,81,137,.12);border-color:rgba(64,81,137,.22)}
.cc-date-control{flex-wrap:nowrap}.cc-date-control>.form-control{min-width:0}.cc-date-picker{padding:0 10px;display:flex;align-items:center;justify-content:center;font-size:15px;min-width:34px;overflow:hidden}.cc-date-picker input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}.cc-date-picker input::-webkit-calendar-picker-indicator{position:absolute;inset:0;width:100%;height:100%;margin:0;cursor:pointer}.cc-date-picker:focus-within{outline:2px solid #8091c9;outline-offset:-2px}.cc-date-picker input:disabled{cursor:default}
.cc-customer-dialog .modal-dialog{margin:12px auto;max-width:min(1120px,calc(100% - 24px));height:calc(100vh - 24px);height:calc(100dvh - 24px);min-height:0;pointer-events:none}
.cc-customer-dialog .modal-dialog.modal-lg{max-width:min(800px,calc(100% - 24px))}
.cc-customer-dialog .modal-content{max-height:100%;min-height:0;display:flex;flex-direction:column;overflow:hidden;pointer-events:auto}
.cc-customer-dialog .modal-header{padding:13px 16px;border-bottom:1px solid var(--bs-border-color,#e9ebec);flex-shrink:0;background:var(--bs-tertiary-bg,var(--vz-light,#f3f6f9))}
.cc-customer-dialog .modal-header .modal-title{font-size:16px;font-weight:600}
.cc-customer-dialog .modal-header .btn-close{margin:0;padding:5px}
.cc-customer-dialog .cc-dialog-form{display:flex;flex-direction:column;flex:1 1 auto;min-height:0;overflow:hidden}
.cc-customer-dialog .modal-body{flex:1 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;padding:12px 16px;scrollbar-width:thin}
.cc-customer-dialog .modal-footer{flex-shrink:0;padding:9px 16px;border-top:1px solid var(--bs-border-color,#e9ebec);background:var(--bs-body-bg,#fff)}
.cc-customer-dialog .cc-form-section{border:1px solid var(--bs-border-color,#e9ebec);border-radius:6px;margin-bottom:10px;background:var(--bs-body-bg,#fff)}
.cc-customer-dialog .cc-section-title{font-size:13px;font-weight:600;margin:0;padding:8px 11px;background:var(--bs-tertiary-bg,var(--vz-light,#f3f6f9));border-bottom:1px solid var(--bs-border-color,#e9ebec);border-radius:6px 6px 0 0;display:flex;align-items:center;gap:7px}
.cc-customer-dialog .cc-section-title i{color:var(--vz-primary,#405189);font-size:16px}
.cc-customer-dialog .cc-section-body{padding:10px 11px 12px}
@media(max-width:575.98px){.cc-customer-dialog .modal-dialog{margin:6px auto;max-width:calc(100% - 12px);height:calc(100dvh - 12px)}.cc-customer-dialog .modal-body{padding:10px}.cc-creation .cc-page-heading{margin-top:0}}
`;
function DetailGrid({ title, fields, values }) {
  return <div className="mb-2"><h6 className="cc-data-heading">{title}</h6><div className="row g-1">{fields.map(([label, key, money, highlight]) => <div className="col-6" key={key}><div className={`cc-value${highlight ? ' cc-value-highlight' : ''}`}><small>{label}</small><strong>{text(values?.[key]).trim() ? (money ? formatMoney(values[key]) : text(values[key])) : '—'}</strong></div></div>)}</div></div>;
}
function CustomerSection({ title, icon, children }) {
  return <section className="cc-form-section"><h6 className="cc-section-title"><i className={icon} aria-hidden="true"/>{title}</h6><div className="cc-section-body"><div className="row g-2">{children}</div></div></section>;
}
const itemOptions = (rows, key, label) => (Array.isArray(rows) ? rows : []).map(normalize).map(row => ({ value: text(row[key]), label: text(row[label] || row.NAME || row.TITLE || row[key]) })).filter(item => item.value);
const formatMoney = value => {
  const number = Number(value);
  return Number.isFinite(number) ? number.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : text(value) || '—';
};
function requestedEdit(location) {
  const fromState = location.state?.srno;
  if (fromState != null && text(fromState).trim()) return { srno: text(fromState).trim(), saleType: text(location.state?.saleType) };
  try {
    const pending = JSON.parse(sessionStorage.getItem('customercreation-edit') || 'null');
    const sameHistoryEntry = pending?.key === location.key;
    const justNavigated = pending?.key === 'pending' && Date.now() - Number(pending.savedAt) < 5000;
    if ((sameHistoryEntry || justNavigated) && pending?.srno) return { srno: text(pending.srno), saleType: text(pending.saleType) };
  } catch { }
  return null;
}
function Dialog({ title, onClose, children, size = 'modal-xl' }) {
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previous; };
  }, []);
  return <><div className="modal-backdrop fade show" onClick={onClose} /><div className="modal show d-block cc-customer-dialog" role="dialog" aria-modal="true" aria-label={title} tabIndex="-1" onKeyDown={event => { if (event.key === 'Escape') onClose(); }}><div className={`modal-dialog modal-dialog-centered modal-dialog-scrollable ${size}`}><div className="modal-content border-0 shadow"><div className="modal-header bg-soft-primary"><h5 className="modal-title">{title}</h5><button type="button" className="btn-close" aria-label="Close" onClick={onClose} /></div>{children}</div></div></div></>;
}

export function CustomerDialog({ cpCode, profilePermission, masters, customerCode, onClose, onSaved }) {
  const [form, setForm] = useState(initialCustomer);
  const [files, setFiles] = useState({ PANImg: null, AadharImg: null });
  const [loading, setLoading] = useState(Boolean(customerCode));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useToastState('', 'error');
  const [warning, setWarning] = useState('');
  const [loadedMasters, setLoadedMasters] = useState(masters || null);
  const canEdit = profilePermission.canEdit;
  useEffect(() => {
    if (masters || !cpCode) return undefined;
    const controller = new AbortController();
    getCustomerCreationPageData(cpCode, controller.signal).then(data => {
      if (!controller.signal.aborted) setLoadedMasters(data);
    }).catch(err => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [cpCode, masters]);
  useEffect(() => {
    if (!customerCode) { setForm(initialCustomer()); setLoading(false); return undefined; }
    const controller = new AbortController();
    getCustomerCreationCustomer(cpCode, customerCode, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      const row = normalize(result);
      setForm({ ...initialCustomer(), ...Object.fromEntries(Object.keys(initialCustomer()).map(key => [key, text(row[key])])), CUST_CODESRNO: text(row.CUST_CODE || customerCode), DOB: dateInput(row.DOB), NOMINEE_DOB: dateInput(row.NOMINEE_DOB) });
    }).catch(err => { if (!controller.signal.aborted) setError(err.message); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [cpCode, customerCode]);
  const effectiveMasters = masters || loadedMasters;
  const titles = useMemo(() => itemOptions(effectiveMasters?.titles, 'SRNO', 'NAME'), [effectiveMasters?.titles]);
  const occupations = useMemo(() => itemOptions(effectiveMasters?.occupations, 'SRNO', 'NAME'), [effectiveMasters?.occupations]);
  const update = (key, value) => setForm(current => ({ ...current, [key]: value }));
  function pickFile(field, file) {
    setError('');
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) return setError('Image must be 2 MB or less.');
    if (!/\.(jpe?g|png|gif)$/i.test(file.name)) return setError('Only JPG, PNG and GIF images are supported.');
    setFiles(current => ({ ...current, [field]: file }));
  }
  async function checkMobile() {
    if (form.MOBILE_NO.length !== 10 || !/^\d+$/.test(form.MOBILE_NO)) return;
    try {
      const result = await checkCustomerCreationMobile(cpCode, form.CUST_CODESRNO, form.MOBILE_NO);
      setWarning(result?.warning || '');
    } catch (err) { setError(err.message); }
  }
  async function submit(event) {
    event.preventDefault(); setError(''); setWarning('');
    if (!canEdit) return;
    if (form.DOB && !dateParts(form.DOB)) return setError('Enter a valid Date of Birth (DD/MM/YYYY).');
    if (form.NOMINEE_DOB && !dateParts(form.NOMINEE_DOB)) return setError('Enter a valid Nominee Date of Birth (DD/MM/YYYY).');
    if (!form.TITLE_CODE || !form.FIRST_NAME.trim() || !form.MIDDLE_NAME.trim() || !form.LAST_NAME.trim()) return setError('Select Title and enter First, Middle and Last Name.');
    if (!/^\d{10}$/.test(form.MOBILE_NO)) return setError('Enter valid Contact No.');
    if (!form.AGE.trim() || !form.OCCUPATION_CODE || !form.STATE.trim() || !form.CITY.trim()) return setError('Enter Age, Occupation, State and City.');
    if (!/^\d{6}$/.test(form.PINCODE)) return setError('Enter valid Pincode.');
    if (form.ADDRESS.trim().length <= 4) return setError('Enter valid address.');
    if (!/^\d{12}$/.test(form.AADHAR_NO)) return setError('Enter valid Aadhaar number.');
    if (!form.NOMINEE_NAME.trim() || !form.NOMINEE_AGE.trim() || !form.NOMINEE_RELATION.trim()) return setError('Enter nominee name, age and relation.');
    if (form.PAN_CARD_NO && form.PAN_CARD_NO.length !== 10) return setError('Enter valid PAN Card No.');
    if (form.EMAIL && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.EMAIL)) return setError('Please Enter Valid Email.');
    if (!await confirmAction(`${form.CUST_CODESRNO ? 'Update' : 'Add'} details of ${form.FIRST_NAME} ${form.LAST_NAME}?`, { confirmButtonText: `Yes, ${form.CUST_CODESRNO ? 'Update' : 'Save'}` })) return;
    const body = new FormData();
    Object.entries(form).forEach(([key, value]) => body.append(key, key === 'DOB' || key === 'NOMINEE_DOB' ? dateForApi(value) : text(value)));
    if (files.PANImg) body.append('PANImg', files.PANImg);
    if (files.AadharImg) body.append('AadharImg', files.AadharImg);
    setSaving(true);
    const closeLoading = showLoadingAlert('Saving customer details...', 'Please wait while customer details are being saved.');
    try {
      const result = await saveCustomerCreationCustomer(cpCode, body);
      onSaved(result.message || 'Customer saved successfully.');
    } catch (err) { setError(err.message); }
    finally { closeLoading(); setSaving(false); }
  }
  const field = (key, label, required = false, type = 'text', props = {}) => <div className={`col-12 col-sm-6 ${['FIRST_NAME','MIDDLE_NAME','LAST_NAME'].includes(key) ? 'col-lg-3' : 'col-lg-4'}`} key={key}><label className="form-label" htmlFor={`cc-${key}`}>{label}{required && <span className="text-danger ms-1">*</span>}</label>{type === 'date' ? <EditableDate id={`cc-${key}`} value={form[key]} disabled={!canEdit || saving} onChange={value => update(key, value)}/> : <input id={`cc-${key}`} className="form-control form-control-sm" type={type} value={form[key] || ''} disabled={!canEdit || saving} maxLength={props.maxLength} inputMode={props.inputMode} onBlur={key === 'MOBILE_NO' ? checkMobile : undefined} onChange={event => update(key, props.numeric ? event.target.value.replace(/\D/g, '') : props.upper ? event.target.value.toUpperCase() : event.target.value)} />}</div>;
  const select = (key, label, options, required) => <div className={`col-12 col-sm-6 ${key === 'TITLE_CODE' ? 'col-lg-3' : 'col-lg-4'}`} key={key}><SearchableSelect id={`cc-${key}`} label={label} options={options} value={form[key]} onChange={value => update(key, value)} disabled={!canEdit || saving} required={required} placeholder={`Select ${label}`} /></div>;
  if (!profilePermission.canView) return <Dialog title="Customer Details" onClose={onClose} size="modal-lg"><div className="modal-body"><div className="alert alert-warning mb-0">You do not have permission to access customer details.</div></div></Dialog>;
  return <><style>{creationStyles}</style><Dialog title={`${customerCode ? (canEdit ? 'Update' : 'Customer') : 'Add'} Customer Details`} onClose={onClose}>
    <form onSubmit={submit} className="cc-dialog-form"><div className="modal-body"><input type="hidden" name="CUST_CODESRNO" value={form.CUST_CODESRNO} readOnly/>
      {loading && <div className="text-center py-4"><span className="spinner-border spinner-border-sm text-primary me-2" role="status" />Loading customer details...</div>}
      {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}{warning && <div className="alert alert-warning py-2" role="status">{warning}</div>}
      {!loading && <>
        <CustomerSection title="Personal Information" icon="ri-user-line">
        {select('TITLE_CODE', 'Title', titles, true)}{field('FIRST_NAME', 'First Name', true, 'text', { maxLength: 50 })}{field('MIDDLE_NAME', 'Middle Name', true, 'text', { maxLength: 50 })}{field('LAST_NAME', 'Last Name', true, 'text', { maxLength: 50 })}
        </CustomerSection>
        <CustomerSection title="Contact & Personal Details" icon="ri-contacts-book-line">
        {field('MOBILE_NO', 'Contact No.', true, 'tel', { maxLength: 10, inputMode: 'numeric', numeric: true })}{field('OPTION_CONTACT_NO', 'Contact No. (Optional)', false, 'text', { maxLength: 25 })}{field('EMAIL', 'Email', false, 'email', { maxLength: 50 })}{field('DOB', 'Date of Birth', false, 'date')}{field('AGE', 'Age', true, 'text', { maxLength: 3, numeric: true })}{select('OCCUPATION_CODE', 'Occupation', occupations, true)}
        </CustomerSection>
        <CustomerSection title="Address Details" icon="ri-map-pin-line">
        {field('STATE', 'State', true, 'text', { maxLength: 50 })}{field('CITY', 'City', true, 'text', { maxLength: 50 })}{field('PINCODE', 'Zip/Postal Code', true, 'text', { maxLength: 6, inputMode: 'numeric', numeric: true })}
        <div className="col-12"><label className="form-label" htmlFor="cc-ADDRESS">Address <span className="text-danger">*</span></label><textarea id="cc-ADDRESS" className="form-control form-control-sm" rows="2" maxLength={500} value={form.ADDRESS} disabled={!canEdit || saving} onChange={event => update('ADDRESS', event.target.value)} /></div>
        </CustomerSection>
        <CustomerSection title="Identity Documents" icon="ri-id-card-line">
        {field('PAN_CARD_NO', 'PAN Card No.', false, 'text', { maxLength: 10, upper: true })}
        <div className="col-12 col-md-4"><label className="form-label" htmlFor="cc-pan-image">Upload PAN Card (max 2 MB)</label>{form.PAN_CARD_IMG && <a className="small d-block mb-1" href={url(`/Images/${encodeURIComponent(form.PAN_CARD_IMG)}`)} target="_blank" rel="noreferrer">View current PAN image</a>}<input id="cc-pan-image" className="form-control form-control-sm" type="file" accept=".jpg,.jpeg,.png,.gif" disabled={!canEdit || saving} onChange={event => pickFile('PANImg', event.target.files?.[0])}/>{files.PANImg && <small className="text-muted">{files.PANImg.name}</small>}</div>
        {field('AADHAR_NO', 'Aadhaar No.', true, 'text', { maxLength: 12, inputMode: 'numeric', numeric: true })}
        <div className="col-12 col-md-4"><label className="form-label" htmlFor="cc-aadhar-image">Upload Aadhaar Card (max 2 MB)</label>{form.AADHAR_IMG && <a className="small d-block mb-1" href={url(`/Images/${encodeURIComponent(form.AADHAR_IMG)}`)} target="_blank" rel="noreferrer">View current Aadhaar image</a>}<input id="cc-aadhar-image" className="form-control form-control-sm" type="file" accept=".jpg,.jpeg,.png,.gif" disabled={!canEdit || saving} onChange={event => pickFile('AadharImg', event.target.files?.[0])}/>{files.AadharImg && <small className="text-muted">{files.AadharImg.name}</small>}</div>
        </CustomerSection>
        <CustomerSection title="Nominee Details" icon="ri-team-line">
        {field('NOMINEE_NAME', 'Nominee Name', true)}{field('NOMINEE_DOB', 'Nominee Date of Birth', false, 'date')}{field('NOMINEE_AGE', 'Nominee Age', true, 'text', { numeric: true, maxLength: 3 })}{field('NOMINEE_RELATION', 'Nominee Relation', true)}{field('NOMINEE_AADHAR', 'Nominee Aadhaar No.', false, 'text', { numeric: true, maxLength: 12 })}{field('NOMINEE_PAN', 'Nominee PAN Card No.', false, 'text', { upper: true, maxLength: 10 })}
        </CustomerSection>
      </>}
    </div><div className="modal-footer"><button type="button" className="btn btn-light" onClick={onClose}>Close</button>{canEdit && !loading && <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : customerCode ? 'Update Customer' : 'Add Customer'}</button>}</div></form>
  </Dialog></>;
}

export default function CustomercreationPage({ companySelection, menuList = [] }) {
  const location = useLocation();
  const navigate = useNavigate();
  const cpCode = text(companySelection?.selected?.code);
  const pagePermission = getPagePermission(menuList, menuId);
  const customerPermission = getPagePermission(menuList, 15);
  const editRequest = useMemo(() => requestedEdit(location), [location.key, location.state]);
  const [masters, setMasters] = useState(null);
  const [form, setForm] = useState(initialSaleForm);
  const [plots, setPlots] = useState([]);
  const [plotDetails, setPlotDetails] = useState(null);
  const [projectInfo, setProjectInfo] = useState(null);
  const [loading, setLoading] = useState(false);
  const [plotsLoading, setPlotsLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useToastState('', 'error');
  const [notice, setNotice] = useToastState('', 'success');
  const [dialog, setDialog] = useState(null);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [pageReady, setPageReady] = useState(false);
  const [pageRefresh, setPageRefresh] = useState(0);

  useEffect(() => {
    if (editRequest?.srno) {
      try { sessionStorage.setItem('customercreation-edit', JSON.stringify({ ...editRequest, key: location.key, savedAt: Date.now() })); } catch { }
    }
  }, [editRequest?.srno, editRequest?.saleType, location.key]);

  useEffect(() => {
    const controller = new AbortController();
    if (!cpCode || !pagePermission.canView) { setPageReady(true); return () => controller.abort(); }
    setLoading(true); setError(''); setPageReady(false);
    (async () => {
      const pageData = await getCustomerCreationPageData(cpCode, controller.signal);
      if (!Array.isArray(pageData?.projects) || !Array.isArray(pageData?.statuses) || !Array.isArray(pageData?.branches) || !Array.isArray(pageData?.customers)) throw new Error('Customer Creation master API returned incomplete data.');
      let nextForm = initialSaleForm();
      if (editRequest?.srno) {
        const detail = normalize(await getCustomerCreationSaleOrder(cpCode, editRequest.srno, editRequest.saleType, controller.signal));
        const isToken = editRequest.saleType.toLowerCase() === 'token';
        nextForm = {
          ...nextForm,
          SRNO: isToken ? '0' : editRequest.srno,
          TOKEN_SRNO: isToken ? editRequest.srno : '0',
          TokenType: isToken ? 'Token' : '',
          CUST_CODE: text(detail.CUST_CODE), BRANCH_CODE: text(detail.BRANCH_CODE),
          PROJECT_CODE: text(detail.PROJECT_CODE), PLOT_NO: text(detail.PLOT_SRNO || detail.PLOT_CODE || detail.PLOT_NO),
          PURCHASE_CODE: text(detail.PURCHASE_CODE), TOKEN_EXPIRED_DATE: dateInput(detail.TOKEN_EXPIRED_DATE),
          BOOKING_DATE: dateInput(detail.BOOKING_DATE), AGREEMENT_DATE: dateInput(detail.AGREEMENT_DATE), EMI_START_DATE: dateInput(detail.EMI_START_DATE),
          ACTUAL_RATE: text(detail.ACTUAL_RATE || '0'), SALE_RATE: text(detail.SALE_RATE || '0'), PAY_AMOUNT: text(detail.AMOUNT || detail.PAY_AMOUNT || '0'),
          PAY_BY: text(detail.PAY_BY || 'Bank'), CHEQUE_DATE: dateInput(detail.CHEQUE_DATE), UTR_NO: text(detail.UTR_NO), RECEIPT_NO: text(detail.RECEIPT_NO), REMARK: text(detail.REMARK)
        };
        if (!nextForm.PROJECT_CODE || !nextForm.CUST_CODE) throw new Error('The selected customer entry is incomplete; it cannot safely be submitted as a new record. Return to the report and reopen it.');
      }
      if (!controller.signal.aborted) { setMasters(pageData); setForm(nextForm); setPlots([]); setPlotDetails(null); setPageReady(true); }
    })().catch(err => { if (!controller.signal.aborted) setError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [cpCode, pagePermission.canView, editRequest?.srno, editRequest?.saleType, pageRefresh]);

  useEffect(() => {
    if (!cpCode || !form.PROJECT_CODE || !pageReady) { setPlots([]); return undefined; }
    const controller = new AbortController();
    setPlotsLoading(true);
    getCustomerCreationPlots(cpCode, form.PROJECT_CODE, controller.signal).then(result => {
      if (!controller.signal.aborted) setPlots(Array.isArray(result) ? result.map(normalize) : []);
    }).catch(err => { if (!controller.signal.aborted) { setPlots([]); setError(err.message); } })
      .finally(() => { if (!controller.signal.aborted) setPlotsLoading(false); });
    return () => controller.abort();
  }, [cpCode, form.PROJECT_CODE, pageReady]);

  useEffect(() => {
    if (!cpCode || !form.PROJECT_CODE || !form.PLOT_NO || !pageReady) { setPlotDetails(null); return undefined; }
    const controller = new AbortController();
    getCustomerCreationPlotDetails(cpCode, form.PROJECT_CODE, form.PLOT_NO, form.SRNO, controller.signal).then(result => {
      if (!controller.signal.aborted) setPlotDetails(normalize(result));
    }).catch(err => { if (!controller.signal.aborted) { setPlotDetails(null); setError(err.message); } });
    return () => controller.abort();
  }, [cpCode, form.PROJECT_CODE, form.PLOT_NO, form.SRNO, pageReady]);

  const options = useMemo(() => ({
    customers: itemOptions(masters?.customers, 'CUST_CODE', 'CUST_DTL'),
    projects: itemOptions(masters?.projects, 'PROJECT_CODE', 'NAME'),
    statuses: itemOptions(masters?.statuses, 'SRNO', 'NAME'),
    branches: itemOptions(masters?.branches, 'BRANCH_CODE', 'NAME'),
    titles: itemOptions(masters?.titles, 'SRNO', 'NAME'),
    occupations: itemOptions(masters?.occupations, 'SRNO', 'NAME')
  }), [masters]);
  const selectedStatus = options.statuses.find(item => item.value === form.PURCHASE_CODE)?.label || '';
  const selectedProject = (masters?.projects || []).map(normalize).find(row => text(row.PROJECT_CODE).trim() === text(form.PROJECT_CODE).trim());
  const projectFields = ['MAUJA', 'KHASARA', 'TALUKA', 'DISTRICT'];
  const needsProjectInfo = projectFields.some(key => !text(selectedProject?.[key]).trim());
  const projectInfoKey = `${cpCode}:${form.PROJECT_CODE}`;
  const currentProjectInfo = projectInfo?.key === projectInfoKey ? projectInfo : null;
  useEffect(() => {
    if (!cpCode || !form.PROJECT_CODE || !pageReady || !pagePermission.canView || !needsProjectInfo) return;
    const controller = new AbortController();
    setProjectInfo({ key: projectInfoKey, loading: true });
    getProjectDetails(cpCode, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      const records = Array.isArray(result) ? result : Array.isArray(result?.data) ? result.data : [];
      const record = records.map(normalize).find(row => text(row.PROJECT_CODE).trim() === text(form.PROJECT_CODE).trim());
      setProjectInfo({ key: projectInfoKey, record, error: record ? '' : 'Selected project was not returned by the project details API.' });
    }).catch(err => {
      if (!controller.signal.aborted) setProjectInfo({ key: projectInfoKey, error: err.message || 'Unable to load project details.' });
    });
    return () => controller.abort();
  }, [cpCode, form.PROJECT_CODE, pageReady, pagePermission.canView, needsProjectInfo, projectInfoKey]);
  const projectDisplay = Object.fromEntries(projectFields.map(key => [key, text(selectedProject?.[key]).trim() || text(currentProjectInfo?.record?.[key]).trim()]));
  const plotOptions = useMemo(() => {
    const available = plots.map(row => ({ value: text(row.SRNO), label: `Plot No ${text(row.PLOT_NO || row.PLOT || row.SRNO)}` }));
    if (form.PLOT_NO && !available.some(item => item.value === form.PLOT_NO)) available.push({ value: form.PLOT_NO, label: `Selected Plot ${text(plotDetails?.PLOT_NO) || form.PLOT_NO}` });
    return available;
  }, [plots, form.PLOT_NO, plotDetails]);
  const update = (key, value) => setForm(current => ({ ...current, [key]: value }));
  function openCustomerDialog(code = '') {
    if (!customerPermission.canView) return setError('You do not have permission to access customer details.');
    setDialog({ customerCode: code });
  }
  function resetPage() {
    setError(''); setNotice(''); setMasters(null); setForm(initialSaleForm()); setPlots([]); setPlotDetails(null); setProjectInfo(null); setPaymentOpen(false); setDialog(null); setPageReady(false);
    try { sessionStorage.removeItem('customercreation-edit'); } catch { }
    navigate('/customercreation', { replace: true, state: null });
    setPageRefresh(value => value + 1);
  }
  async function customerSaved(message) {
    setNotice(message); setError(''); setDialog(null);
    try {
      const data = await getCustomerCreationPageData(cpCode);
      setMasters(current => ({ ...current, customers: data.customers }));
    } catch (err) { setError(`Customer saved, but the customer list could not be refreshed: ${err.message}`); }
  }
  function validate() {
    if (!form.CUST_CODE) return 'Select Customer.';
    if (!form.PROJECT_CODE) return 'Select project.';
    if (!form.BRANCH_CODE) return 'Select branch.';
    if (!form.PLOT_NO) return 'Select plot no.';
    if (!form.PURCHASE_CODE) return 'Select purchase/status.';
    if (!form.BOOKING_DATE) return 'Enter Booking Date.';
    if (!form.AGREEMENT_DATE) return 'Select agreement date.';
    if (!form.EMI_START_DATE) return 'Select EMI start date.';
    if (selectedStatus.toLowerCase() === 'token' && !form.TOKEN_EXPIRED_DATE) return 'Please select token expired date.';
    for (const [key, label] of [['BOOKING_DATE','Booking Date'], ['AGREEMENT_DATE','Agreement Date'], ['EMI_START_DATE','EMI Start Date'], ['TOKEN_EXPIRED_DATE','Token Expired Date'], ['CHEQUE_DATE','Cheque Date']]) {
      if (form[key] && !dateParts(form[key])) return `Enter a valid ${label} (DD/MM/YYYY).`;
    }
    return '';
  }
  async function submit(event) {
    event.preventDefault(); setError(''); setNotice('');
    if (!pagePermission.canEdit) return setError('You do not have permission to add or update customer entries.');
    const validation = validate(); if (validation) return setError(validation);
    const projectLabel = options.projects.find(item => item.value === form.PROJECT_CODE)?.label || form.PROJECT_CODE;
    const plotLabel = plotOptions.find(item => item.value === form.PLOT_NO)?.label || form.PLOT_NO;
    const customerLabel = options.customers.find(item => item.value === form.CUST_CODE)?.label || form.CUST_CODE;
    if (!await confirmAction(`Are you sure to ${editRequest?.srno ? 'update' : 'save'} ${plotLabel} [${projectLabel}] for ${customerLabel}?`, { confirmButtonText: `Yes, ${editRequest?.srno ? 'Update' : 'Save'}` })) return;
    const body = new FormData();
    Object.entries(form).forEach(([key, value]) => body.append(key, key === 'BOOKING_DATE' || key === 'AGREEMENT_DATE' || key === 'EMI_START_DATE' || key === 'TOKEN_EXPIRED_DATE' || key === 'CHEQUE_DATE' ? dateForApi(value) : text(value)));
    setSaving(true);
    const closeLoading = showLoadingAlert('Saving customer entry...');
    try {
      const result = await saveCustomerCreationSaleOrder(cpCode, body);
      setNotice(result.message || 'Customer entry saved successfully.');
      try { sessionStorage.removeItem('customercreation-edit'); } catch { }
      navigate('/customerentrymodify', { replace: true, state: { notice: result.message || 'Customer entry saved successfully.' } });
    } catch (err) { setError(err.message); }
    finally { closeLoading(); setSaving(false); }
  }

  if (!cpCode) return <div className="page-content"><div className="container-fluid"><div className="alert alert-warning">Select a company to create customer entries.</div></div></div>;
  return <div className="page-content cc-creation"><style>{creationStyles}</style><div className="container-fluid">
    <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 cc-page-heading"><div><h4 className="fs-17 fw-semibold mb-1">Customer Creation</h4><div className="text-muted small">{editRequest?.srno ? `Edit customer entry · ${options.customers.find(item => item.value === form.CUST_CODE)?.label || ''}` : 'Create a customer booking or agreement'}</div></div><div className="d-flex gap-2"><button type="button" className="btn btn-light btn-sm" onClick={() => navigate('/customerentrymodify')}><i className="ri-arrow-left-line me-1"/>Customer Entries</button><button type="button" className="btn btn-soft-primary btn-sm" onClick={resetPage} disabled={loading}><i className="ri-refresh-line me-1"/>Refresh</button><button type="button" className="btn btn-soft-primary btn-sm" onClick={resetPage} disabled={loading}><i className="ri-add-line me-1"/>New</button></div></div>
    {!pagePermission.canView && <div className="alert alert-warning">{pagePermission.found ? 'You do not have permission to view Customer Creation.' : `Customer Creation (menu ID ${menuId}) is not present in your login menu.`}</div>}
    
    {error && <div className="alert alert-danger py-2 d-flex align-items-center justify-content-between gap-2" role="alert"><span>{error}</span><button type="button" className="btn-close flex-shrink-0" aria-label="Dismiss" onClick={() => setError('')}/></div>}
    {loading && <div className="card"><div className="card-body text-center py-5"><span className="spinner-border spinner-border-sm text-primary me-2" role="status"/>Loading customer entry...</div></div>}
    {pagePermission.canView && !loading && pageReady && <form onSubmit={submit}>
      <div className="row g-2 align-items-stretch">
        <div className="col-12 col-xl-4"><section className="card h-100 cc-main-card"><div className="card-header d-flex align-items-center"><h5 className="card-title mb-0 flex-grow-1"><i className="ri-user-location-line text-primary me-2"/>Customer & Project</h5><span className="badge bg-soft-primary text-primary">{editRequest?.srno ? 'Edit' : 'Add'}</span></div><div className="card-body">
          <div className="mb-3"><SearchableSelect id="cc-customer" label="Select Customer" options={options.customers} value={form.CUST_CODE} onChange={value => update('CUST_CODE', value)} disabled={!pagePermission.canEdit || loading} required placeholder="Search or select customer"/><div className="d-flex gap-2 mt-2">{customerPermission.canEdit && <button type="button" className="btn btn-soft-primary btn-sm" onClick={() => openCustomerDialog()}><i className="ri-user-add-line me-1"/>Add Customer</button>}{customerPermission.canEdit && form.CUST_CODE && <button type="button" className="btn btn-soft-success btn-sm" onClick={() => openCustomerDialog(form.CUST_CODE)}><i className="ri-edit-line me-1"/>View / Edit Customer</button>}</div></div>
          <div className="mb-3"><SearchableSelect id="cc-branch" label="Branch" options={options.branches} value={form.BRANCH_CODE} onChange={value => update('BRANCH_CODE', value)} disabled={!pagePermission.canEdit} required placeholder="Select Branch"/></div>
          <div className="mb-3"><SearchableSelect id="cc-project" label="Project" options={options.projects} value={form.PROJECT_CODE} onChange={value => { setError(''); setPlotDetails(null); setPlots([]); setForm(current => ({ ...current, PROJECT_CODE: value, PLOT_NO: '' })); }} disabled={!pagePermission.canEdit} required placeholder="Select Project"/></div>
          <DetailGrid title="Project Details" fields={[['Mauja','MAUJA'],['Khasara','KHASARA'],['Taluka','TALUKA'],['District','DISTRICT']]} values={projectDisplay}/>
          {form.PROJECT_CODE && needsProjectInfo && (currentProjectInfo?.loading ? <div className="small text-muted" role="status">Loading project details...</div> : currentProjectInfo?.error ? <div className="small text-warning" role="alert">{currentProjectInfo.error}</div> : currentProjectInfo?.record && projectFields.some(key => !projectDisplay[key]) ? <div className="small text-muted">Some project details are not available in the API response.</div> : null)}
        </div></section></div>
        <div className="col-12 col-xl-4"><section className="card h-100 cc-main-card"><div className="card-header"><h5 className="card-title mb-0"><i className="ri-map-pin-line text-primary me-2"/>Plot Details</h5></div><div className="card-body">
          <div className="mb-3"><SearchableSelect id="cc-plot" label="Plot No." options={plotOptions} value={form.PLOT_NO} onChange={value => { setError(''); update('PLOT_NO', value); }} disabled={!pagePermission.canEdit || !form.PROJECT_CODE || plotsLoading} required placeholder={plotsLoading ? 'Loading plots...' : 'Select Plot'}/>{form.PROJECT_CODE && !plotsLoading && !plotOptions.length && <div className="small text-muted mt-1">No available plots were returned for this project.</div>}</div>
          <DetailGrid title="Plot Information" fields={[['Measurement','MEASUREMENT'],['Area sq.mtr.','AREA_SQ_MTR'],['Area sq.ft.','AREA_SQ_FT'],['Rate','RATE']]} values={plotDetails}/>
          <DetailGrid title="Payment Details" fields={[['Total Cost','TOTAL_COST',true,true],['Down Payment','DOWN_PAYMENT',true],['Balance Amount','BALANCE_AMOUNT',true],['EMI Amount','EMI_AMOUNT',true],['Paid EMI Amount','EMI_AMOUNT_PAID',true],['B.V.','BV_SHOW',true],['Tenure','TENURE']]} values={plotDetails}/>
          <DetailGrid title="Directions" fields={[['East','EAST'],['West','WEST'],['North','NORTH'],['South','SOUTH']]} values={plotDetails}/>
        </div></section></div>
        <div className="col-12 col-xl-4"><section className="card h-100 cc-main-card"><div className="card-header"><h5 className="card-title mb-0"><i className="ri-calendar-check-line text-primary me-2"/>Booking Information</h5></div><div className="card-body">
          <div className="mb-3"><SearchableSelect id="cc-status" label="Purchase / Status" options={options.statuses} value={form.PURCHASE_CODE} onChange={value => update('PURCHASE_CODE', value)} disabled={!pagePermission.canEdit} required placeholder="Select Purchase / Status"/></div>
          {selectedStatus.toLowerCase() === 'token' && <div className="mb-3"><label className="form-label" htmlFor="cc-token-expiry">Token Expired Date <span className="text-danger">*</span></label><EditableDate id="cc-token-expiry" value={form.TOKEN_EXPIRED_DATE} disabled={!pagePermission.canEdit} onChange={value => update('TOKEN_EXPIRED_DATE', value)}/></div>}

          <div className="mb-3"><label className="form-label" htmlFor="cc-booking-date">Booking Date <span className="text-danger">*</span></label><EditableDate id="cc-booking-date" value={form.BOOKING_DATE} disabled={!pagePermission.canEdit} onChange={value => update('BOOKING_DATE', value)}/></div>
          <div className="mb-3"><label className="form-label" htmlFor="cc-agreement-date">Agreement Date <span className="text-danger">*</span></label><EditableDate id="cc-agreement-date" value={form.AGREEMENT_DATE} disabled={!pagePermission.canEdit} onChange={value => setForm(current => ({ ...current, AGREEMENT_DATE: value, EMI_START_DATE: dateParts(value) && dateInput(value) !== dateInput(current.AGREEMENT_DATE) ? addMonth(value) : current.EMI_START_DATE }))}/></div>
          <div className="mb-3"><label className="form-label" htmlFor="cc-emi-start">EMI Start Date <span className="text-danger">*</span></label><EditableDate id="cc-emi-start" value={form.EMI_START_DATE} disabled={!pagePermission.canEdit} onChange={value => update('EMI_START_DATE', value)}/></div>
          <button type="button" className="btn btn-link btn-sm p-0 mb-2" aria-expanded={paymentOpen} onClick={() => setPaymentOpen(value => !value)}>{paymentOpen ? 'Hide' : 'Show'} optional payment / receipt fields</button>
          {paymentOpen && <div className="row g-2 border rounded p-2 mb-3">{[['PAY_BY','Pay By'],['CHEQUE_DATE','Cheque Date'],['UTR_NO','UTR / Cheque No.'],['RECEIPT_NO','Receipt No.'],['PAY_AMOUNT','Paid Amount']].map(([key,label]) => <div className="col-12 col-md-6" key={key}><label className="form-label" htmlFor={`cc-${key}`}>{label}</label>{key === 'CHEQUE_DATE' ? <EditableDate id={`cc-${key}`} value={form[key]} disabled={!pagePermission.canEdit} onChange={value => update(key, value)}/> : <input id={`cc-${key}`} className="form-control form-control-sm" type="text" value={form[key]} disabled={!pagePermission.canEdit} onChange={event => update(key, event.target.value)}/>}</div>)}</div>}
          <div className="mb-3"><label className="form-label" htmlFor="cc-remark">Remark</label><input id="cc-remark" className="form-control form-control-sm" value={form.REMARK} maxLength={250} disabled={!pagePermission.canEdit} onChange={event => update('REMARK', event.target.value)}/></div>
          {pagePermission.canEdit && <div className="d-flex justify-content-end flex-wrap gap-2 mt-2 pt-2 border-top"><button type="button" className="btn btn-light btn-sm" onClick={() => navigate('/customerentrymodify')}>Cancel</button><button type="submit" className="btn btn-primary btn-sm" disabled={saving || !pageReady || plotsLoading}>{saving ? <><span className="spinner-border spinner-border-sm me-2" role="status"/>Saving...</> : <><i className="ri-save-line me-1"/>{editRequest?.srno ? 'Update Customer Entry' : 'Save Customer Entry'}</>}</button></div>}
          {editRequest?.srno && <div className="alert alert-info py-2 small mb-0">Editing existing entry. If its navigation details are unavailable, this page will not submit it as a new booking.</div>}
        </div></section></div>
      </div>
    </form>}
    {dialog && <CustomerDialog cpCode={cpCode} profilePermission={customerPermission} masters={masters} customerCode={dialog.customerCode} onClose={() => setDialog(null)} onSaved={customerSaved}/>}
  </div></div>;
}
