import React, { useEffect, useMemo, useState } from 'react';
import { useToastState } from '../utils/toastState.js';
import { useLocation, useNavigate } from 'react-router-dom';
import SearchableSelect from '../components/SearchableSelect.jsx';
import { getPagePermission } from '../services/pagePermission.js';
import { confirmAction, showLoadingAlert } from '../utils/confirmation.js';
import { showToast } from '../components/ToastNotifications.jsx';
import { getTokenOrderDetails, getTokenOrderPageData, getTokenOrderPlotDetails, getTokenOrderPlots, saveTokenOrder, sendTokenOrderSms, url } from '../services/sacchidanandApi.js';

export const menuId = 22;
const text = value => value == null ? '' : String(value);
const normalize = row => Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key.toUpperCase(), value]));
const blankForm = () => ({ SRNO: '0', GROUP_CODE: '', CUSTOMER_NAME: '', MOBILE_NO: '', TOKEN_EXPIRED_DATE: '', PROJECT_CODE: '', PLOT_NO: '', BOOKING_DATE: '', PAY_AMOUNT: '', PAY_BY: 'Bank', CHEQUE_DATE: '', CHQ_BANK: '', UTR_NO: '', RECEIPT_NO: '', REMARK: '', AADHAR_NO: '', PREPARED_BY_NAME: '', AADHAR_IMG: '', PREPARED_BY_SIGN_IMG: '', CUSTOMER_SIGN_IMG: '' });
const two = value => String(value).padStart(2, '0');
function dateParts(value) {
  const raw = text(value).trim(); const iso = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:$|[T\s])/); const dmY = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/); const digits = raw.match(/^(\d{2})(\d{2})(\d{4})$/); const m = dmY || digits;
  if (!iso && !m) return null;
  const [year, month, day] = (iso ? [iso[1], iso[2], iso[3]] : [m[3], m[2], m[1]]).map(Number);
  const date = new Date(0); date.setFullYear(year, month - 1, day); date.setHours(12, 0, 0, 0);
  return year > 0 && year < 10000 && date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? { year, month, day } : null;
}
const dateValue = value => { const p = dateParts(value); return p ? `${two(p.day)}/${two(p.month)}/${String(p.year).padStart(4, '0')}` : ''; };
const today = () => { const now = new Date(); return `${two(now.getDate())}/${two(now.getMonth() + 1)}/${now.getFullYear()}`; };
const imgUrl = name => { const file = text(name).split(/[\\/]/).pop(); return file ? url(`/Images/${encodeURIComponent(file)}`) : ''; };
function requestedEdit(location) {
  const fromState = location.state?.srno;
  if (fromState != null && text(fromState).trim()) return text(fromState).trim();
  try {
    const pending = JSON.parse(sessionStorage.getItem('tokenorder-edit') || 'null');
    if (pending?.srno && (pending.key === location.key || (pending.key === 'pending' && Date.now() - Number(pending.savedAt) < 8000))) return text(pending.srno);
  } catch { }
  return '';
}
function Value({ label, value }) { return <div className="col-6"><div className="token-value"><small>{label}</small><strong>{text(value).trim() || '—'}</strong></div></div>; }

export default function TokenorderPage({ companySelection, menuList = [] }) {
  const location = useLocation(); const navigate = useNavigate();
  const cpCode = text(companySelection?.selected?.code);
  const menuPermission = getPagePermission(menuList, menuId);
  const permission = { ...menuPermission, canEdit: menuPermission.canEdit && cpCode !== '0' };
  const editSrno = requestedEdit(location);
  const [masters, setMasters] = useState({ projects: [], statuses: [], groups: [], customers: [] });
  const [plots, setPlots] = useState([]);
  const [plotDetails, setPlotDetails] = useState(null);
  const [form, setForm] = useState(blankForm);
  const [files, setFiles] = useState({ AadharImg: null, preparedSignatureImg: null, custSignatureImg: null });
  const [soldRecord, setSoldRecord] = useState(false);
  const [loading, setLoading] = useState(false);
  const [plotsLoading, setPlotsLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useToastState('', 'error');
  const [notice, setNotice] = useToastState('', 'success');
  const [reloadKey, setReloadKey] = useState(0);
  const filePreviews = useMemo(() => Object.fromEntries(Object.entries(files).map(([field, file]) => [field, file ? URL.createObjectURL(file) : ''])), [files]);
  useEffect(() => () => { Object.values(filePreviews).forEach(preview => { if (preview) URL.revokeObjectURL(preview); }); }, [filePreviews]);

  useEffect(() => {
    if (!cpCode || !permission.canView) { setMasters({ projects: [], statuses: [], groups: [], customers: [] }); return undefined; }
    const controller = new AbortController(); setError(''); setLoading(true);
    getTokenOrderPageData(cpCode, controller.signal).then(result => { if (!controller.signal.aborted) setMasters({ projects: result.projects.map(normalize), statuses: result.statuses.map(normalize), groups: result.groups.map(normalize), customers: result.customers.map(normalize) }); })
      .catch(err => { if (!controller.signal.aborted) setError(err.message); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [cpCode, permission.canView, reloadKey]);

  useEffect(() => {
    if (!cpCode || !permission.canView || !editSrno) { setForm(blankForm()); setFiles({ AadharImg: null, preparedSignatureImg: null, custSignatureImg: null }); setSoldRecord(false); return undefined; }
    const controller = new AbortController(); setLoading(true); setError(''); setNotice('');
    getTokenOrderDetails(cpCode, editSrno, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      const row = normalize(result?.data ?? result);
      if (text(row.SRNO) !== editSrno) throw new Error('Token details could not be matched to the selected record.');
      const next = { ...blankForm(), SRNO: text(row.SRNO), GROUP_CODE: text(row.GROUP_CODE), CUSTOMER_NAME: text(row.NAME), MOBILE_NO: text(row.MOBILE_NO), TOKEN_EXPIRED_DATE: dateValue(row.TOKEN_EXPIRED_DATE), PROJECT_CODE: text(row.PROJECT_CODE).trim(), PLOT_NO: text(row.PLOT_SRNO), BOOKING_DATE: dateValue(row.BOOKING_DATE), PAY_AMOUNT: text(row.AMOUNT), PAY_BY: text(row.PAY_BY || 'Bank'), CHEQUE_DATE: dateValue(row.CHEQUE_DATE), CHQ_BANK: text(row.CHQ_BANK), UTR_NO: text(row.UTR_NO), RECEIPT_NO: text(row.RECEIPT_NO), REMARK: text(row.REMARK), AADHAR_NO: text(row.AADHAR_NO), PREPARED_BY_NAME: text(row.PREPARED_BY_NAME), AADHAR_IMG: text(row.AADHAR_IMG), PREPARED_BY_SIGN_IMG: text(row.PREPARED_BY_SIGN_IMG), CUSTOMER_SIGN_IMG: text(row.CUSTOMER_SIGN_IMG) };
      setForm(next); setSoldRecord(Number(row.SOLD_SRNO) > 0);
      try { sessionStorage.setItem('tokenorder-edit', JSON.stringify({ srno: editSrno, key: location.key, savedAt: Date.now() })); } catch { }
    }).catch(err => { if (!controller.signal.aborted) setError(err.message); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [cpCode, permission.canView, editSrno, location.key]);

  useEffect(() => {
    if (!cpCode || !form.PROJECT_CODE || !permission.canView) { setPlots([]); setPlotDetails(null); return undefined; }
    const controller = new AbortController(); setPlotsLoading(true); setPlotDetails(null);
    getTokenOrderPlots(cpCode, form.PROJECT_CODE, controller.signal).then(result => { if (!controller.signal.aborted) setPlots(result.map(normalize)); })
      .catch(err => { if (!controller.signal.aborted) setError(err.message); }).finally(() => { if (!controller.signal.aborted) setPlotsLoading(false); });
    return () => controller.abort();
  }, [cpCode, form.PROJECT_CODE, permission.canView]);
  useEffect(() => {
    if (!cpCode || !form.PROJECT_CODE || !form.PLOT_NO || !permission.canView) { setPlotDetails(null); return undefined; }
    const controller = new AbortController();
    getTokenOrderPlotDetails(cpCode, form.PROJECT_CODE, form.PLOT_NO, form.SRNO, controller.signal).then(result => { if (!controller.signal.aborted) setPlotDetails(normalize(result?.data ?? result)); })
      .catch(err => { if (!controller.signal.aborted) { setPlotDetails(null); setError(err.message); } });
    return () => controller.abort();
  }, [cpCode, form.PROJECT_CODE, form.PLOT_NO, form.SRNO, permission.canView]);

  const projectOptions = useMemo(() => masters.projects.map(row => ({ value: text(row.PROJECT_CODE), label: text(row.NAME || row.PROJECT_NAME || row.PROJECT_CODE) })).filter(option => option.value), [masters.projects]);
  const plotOptions = useMemo(() => {
    const options = plots.map(row => ({ value: text(row.SRNO), label: `Plot No ${text(row.PLOT_NO)}` }));
    if (form.PLOT_NO && !options.some(option => option.value === form.PLOT_NO)) options.push({ value: form.PLOT_NO, label: `Plot No ${text(plotDetails?.PLOT_NO || form.PLOT_NO)}` });
    return options;
  }, [plots, form.PLOT_NO, plotDetails]);
  const groupOptions = useMemo(() => masters.groups.map(row => ({ value: text(row.GROUP_CODE), label: text(row.NAME || row.GROUP_NAME) })).filter(option => option.value), [masters.groups]);
  const statusOptions = useMemo(() => {
    const token = masters.statuses.filter(row => /token/i.test(text(row.NAME)));
    return (token.length ? token : [{ SRNO: 'Token', NAME: 'Token' }]).map(row => ({ value: text(row.SRNO || 'Token'), label: text(row.NAME || 'Token') }));
  }, [masters.statuses]);
  function update(key, value) { setForm(current => ({ ...current, [key]: value })); setError(''); }
  function changeProject(value) { setForm(current => ({ ...current, PROJECT_CODE: value, PLOT_NO: '' })); setPlots([]); setPlotDetails(null); }
  function chooseFile(field, file) {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { setError('Images must be 2 MB or less.'); return; }
    if (!/\.(jpe?g|png|gif)$/i.test(file.name)) { setError('Only JPG, PNG and GIF images are supported.'); return; }
    setFiles(current => ({ ...current, [field]: file })); setError('');
  }
  function expiryFor(bookingDate, amount) {
    const parts = dateParts(bookingDate); if (!parts) return '';
    const date = new Date(0); date.setFullYear(parts.year, parts.month - 1, parts.day); date.setHours(12, 0, 0, 0);
    const amt = Number.parseFloat(amount) || 0; let days = 0;
    if (amt <= 2000) days = 7; else if (amt <= 5000) days = 10; else if (amt <= 1000) days = 15; else if (amt <= 50000) days = 30;
    date.setDate(date.getDate() + days); return `${two(date.getDate())}/${two(date.getMonth() + 1)}/${date.getFullYear()}`;
  }
  function selectCustomer(code) {
    const customer = masters.customers.find(row => text(row.CUST_CODE) === text(code));
    if (customer) setForm(current => ({ ...current, CUSTOMER_NAME: text(customer.CUST_DTL || customer.NAME || customer.FIRST_NAME), MOBILE_NO: text(customer.MOBILE_NO || current.MOBILE_NO) }));
  }
  async function submit(event) {
    event.preventDefault(); setError(''); setNotice('');
    if (!cpCode || !permission.canEdit) return setError('Select a company and ensure you have edit permission.');
    if (loading || saving) return;
    if (soldRecord) return setError('This token has already been converted to a sold plot and cannot be edited as a new token.');
    if (!form.CUSTOMER_NAME.trim()) return setError('Enter Customer Name.');
    if (form.MOBILE_NO.length <= 5) return setError('Enter valid mobile no.');
    if (!/^\d{12}$/.test(form.AADHAR_NO)) return setError('Enter valid Aadhar card no.');
    if (!form.AADHAR_IMG && !files.AadharImg) return setError('Please select Aadhar card image.');
    if (!form.PROJECT_CODE) return setError('Select project.');
    if (!form.PLOT_NO) return setError('Select plot no.');
    if (!form.GROUP_CODE) return setError('Select Group Name.');
    if (!dateParts(form.BOOKING_DATE)) return setError('Enter valid Booking Date (DD/MM/YYYY).');
    if (!dateParts(form.TOKEN_EXPIRED_DATE)) return setError('Enter valid Token Expired Date (DD/MM/YYYY).');
    if (!form.PAY_AMOUNT.trim() && form.SRNO === '0') return setError('Enter pay amount.');
    if (!form.RECEIPT_NO.trim() && form.SRNO === '0') return setError('Enter Receipt No.');
    if (!form.PREPARED_BY_NAME.trim() || form.PREPARED_BY_NAME.trim().length <= 3) return setError('Enter valid prepared by name.');
    if (!form.PREPARED_BY_SIGN_IMG && !files.preparedSignatureImg) return setError('Please select prepared by signature.');
    if (!form.CUSTOMER_SIGN_IMG && !files.custSignatureImg) return setError('Please select customer signature.');
    if (!form.PAY_BY.trim() || !form.UTR_NO.trim()) return setError('Enter payment mode and UTR/cheque number.');
    if (form.PAY_BY === 'Cheque' && !dateParts(form.CHEQUE_DATE)) return setError('Enter valid Cheque Date.');
    const action = form.SRNO === '0' ? 'add' : 'update';
    if (!await confirmAction(`Are you sure to ${action} token of plot no ${text(plotDetails?.PLOT_NO)} for ${form.CUSTOMER_NAME}?`, { confirmButtonText: `Yes, ${action}` })) return;
    const body = new FormData();
    Object.entries(form).forEach(([key, value]) => body.append(key, value));
    if (files.AadharImg) body.append('AadharImg', files.AadharImg);
    if (files.preparedSignatureImg) body.append('preparedSignatureImg', files.preparedSignatureImg);
    if (files.custSignatureImg) body.append('custSignatureImg', files.custSignatureImg);
    setSaving(true);
    const closeLoading = showLoadingAlert(`${action === 'add' ? 'Saving' : 'Updating'} token...`, 'Please wait while token details and images are being uploaded.');
    try {
      const result = await saveTokenOrder(cpCode, body);
      closeLoading();
      if (await confirmAction(`${result.message || 'Token saved successfully.'} Send SMS to the customer?`, { confirmButtonText: 'Yes, Send SMS' })) {
        const sms = new FormData();
        sms.append('CUSTOMER_NAME', form.CUSTOMER_NAME); sms.append('MOBILE_NO', form.MOBILE_NO);
        sms.append('PLOT_NO', text(plotDetails?.PLOT_NO)); sms.append('BOOKING_DATE', form.BOOKING_DATE);
        sms.append('PAY_AMOUNT', form.PAY_AMOUNT); sms.append('TOEKN_NO', text(result.tokenNo));
        const closeSmsLoading = showLoadingAlert('Sending SMS...', 'Please wait while the customer SMS is being sent.');
        try { await sendTokenOrderSms(cpCode, sms); }
        catch (smsError) { showToast('error', `Token was saved, but the SMS could not be sent: ${smsError.message}`); }
        finally { closeSmsLoading(); }
      }
      try { sessionStorage.removeItem('tokenorder-edit'); } catch { }
      navigate('/tokendetails', { replace: true, state: { refresh: Date.now() } });
    } catch (err) { setError(err.message); }
    finally { closeLoading(); setSaving(false); }
  }
  function reset() {
    setForm({ ...blankForm(), BOOKING_DATE: today() }); setFiles({ AadharImg: null, preparedSignatureImg: null, custSignatureImg: null }); setSoldRecord(false); setPlots([]); setPlotDetails(null); setError(''); setNotice('');
    try { sessionStorage.removeItem('tokenorder-edit'); } catch { }
    if (editSrno) navigate('/tokenorder', { replace: true, state: null });
  }
  if (!permission.canView) return <div className="alert alert-warning">You do not have permission to view Token Order.</div>;

  const selectedProject = masters.projects.find(row => text(row.PROJECT_CODE) === form.PROJECT_CODE);
  const field = (label, key, required = false, type = 'text', options = {}) => {
    const disabled = options.disabled || !permission.canEdit || (form.SRNO !== '0' && options.addOnly);
    const change = value => { update(key, value); if (key === 'BOOKING_DATE' || key === 'PAY_AMOUNT') setForm(current => ({ ...current, [key]: value, TOKEN_EXPIRED_DATE: expiryFor(key === 'BOOKING_DATE' ? value : current.BOOKING_DATE, key === 'PAY_AMOUNT' ? value : current.PAY_AMOUNT) })); };
    const isDate = ['BOOKING_DATE','TOKEN_EXPIRED_DATE','CHEQUE_DATE'].includes(key);
    const parts = isDate ? dateParts(form[key]) : null;
    return <div className={options.className || 'col-12 col-md-6'} key={key}><label className="form-label" htmlFor={`token-${key}`}>{label}{required && <span className="text-danger ms-1">*</span>}</label>{isDate ? <div className="input-group input-group-sm token-date-control"><input id={`token-${key}`} className={`form-control${form[key] && !parts && form[key].length >= 10 ? ' is-invalid' : ''}`} type="text" inputMode="numeric" placeholder="DD/MM/YYYY" maxLength={10} value={form[key]} disabled={disabled} onChange={event => change(event.target.value)} onBlur={() => { const formatted = dateValue(form[key]); if (formatted && formatted !== form[key]) change(formatted); }}/><span className="input-group-text token-calendar" title="Open calendar"><i className="ri-calendar-line" aria-hidden="true"/><input type="date" aria-label={`Calendar for ${label}`} value={parts ? `${String(parts.year).padStart(4,'0')}-${two(parts.month)}-${two(parts.day)}` : ''} disabled={disabled} onClick={event => { try { event.currentTarget.showPicker?.(); } catch { } }} onChange={event => change(dateValue(event.target.value))}/></span></div> : <input id={`token-${key}`} className="form-control form-control-sm" type={type} value={form[key]} maxLength={options.maxLength} inputMode={options.inputMode} disabled={disabled} placeholder={options.placeholder || `Enter ${label}`} onChange={event => change(options.numeric ? event.target.value.replace(/\D/g, '') : event.target.value)}/>}</div>;
  };
  const imageField = (label, fieldKey, imageKey) => <div className="col-12" key={fieldKey}><label className="form-label" htmlFor={`token-${fieldKey}`}>{label}<span className="text-danger ms-1">*</span></label><input id={`token-${fieldKey}`} className="form-control form-control-sm" type="file" accept="image/jpeg,image/png,image/gif" disabled={!permission.canEdit} onChange={event => chooseFile(fieldKey, event.target.files?.[0])}/><small className="text-muted d-block mt-1">JPG, PNG or GIF; maximum 2 MB.</small>{(files[fieldKey] || form[imageKey]) && <img className="token-image-preview mt-2" src={filePreviews[fieldKey] || imgUrl(form[imageKey])} alt={label}/>}</div>;

  return <div className="page-content token-order-page"><div className="container-fluid"><style>{`.token-order-page .card{margin-bottom:10px;border:1px solid var(--bs-border-color,#e9ebec);border-radius:6px}.token-order-page .card-header{padding:10px 14px;background:var(--bs-tertiary-bg,var(--vz-light,#f3f6f9))}.token-order-page .card-title{font-size:14px;font-weight:600}.token-order-page .card-body{padding:12px 14px}.token-order-page .form-label{font-size:12px;margin-bottom:4px}.token-order-page .form-control,.token-order-page .form-select{font-size:13px;min-height:33px}.token-order-page .mb-3{margin-bottom:10px!important}.token-order-page .token-value{padding:6px 8px;background:var(--bs-tertiary-bg,var(--vz-light,#f3f6f9));border:1px solid var(--bs-border-color,#e9ebec);border-radius:5px;height:100%}.token-order-page .token-value small{display:block;color:var(--bs-secondary-color,#878a99);font-size:11px}.token-order-page .token-value strong{font-size:12px}.token-order-page .token-image-preview{max-height:120px;max-width:100%;object-fit:contain;border:1px solid var(--bs-border-color,#e9ebec);border-radius:4px}.token-order-page .token-section-title{font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;color:var(--bs-secondary-color,#878a99);margin:0 0 7px}.token-order-page .token-heading{margin-top:-8px}.token-order-page .row>*{min-width:0}.token-order-page .token-value{overflow-wrap:anywhere}.token-order-page .token-value strong{display:block}.token-order-page .token-date-control{flex-wrap:nowrap}.token-order-page .token-date-control>.form-control{min-width:0}.token-order-page .token-calendar{position:relative;overflow:hidden;min-width:32px;justify-content:center}.token-order-page .token-calendar input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}.token-order-page .token-calendar input::-webkit-calendar-picker-indicator{position:absolute;inset:0;width:100%;height:100%;margin:0;cursor:pointer}.token-order-page .token-calendar:focus-within{outline:2px solid #8091c9;outline-offset:-2px}@media(max-width:767.98px){.token-order-page .card-body{padding:10px}}`}</style>
    <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2 token-heading"><div><h4 className="mb-0 fs-16">{editSrno ? 'Update Token Order' : 'Token Order'}</h4><small className="text-muted">{editSrno ? `Edit token ${editSrno}` : 'Create a token booking'}</small></div><div className="d-flex gap-2"><button className="btn btn-sm btn-light" type="button" onClick={() => navigate('/tokendetails')}><i className="ri-arrow-left-line me-1"/>Token Details</button>{!editSrno && permission.canEdit && <button className="btn btn-sm btn-light" type="button" onClick={reset}>Reset</button>}</div></div>
    {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}{soldRecord && <div className="alert alert-warning py-2">This plot is already sold to a different customer. Editing is disabled to prevent duplicate token creation.</div>}
    {!permission.canEdit && <div className="alert alert-warning">View-only access. You cannot add or update Token Orders.</div>}
    <form onSubmit={submit} autoComplete="off"><input type="hidden" name="SRNO" value={form.SRNO}/><div className="row g-2 align-items-start"><div className="col-12 col-xl-4"><section className="card"><div className="card-header"><h5 className="card-title mb-0"><i className="ri-user-location-line text-primary me-2" aria-hidden="true"/>Customer & Project</h5></div><div className="card-body"><div className="row g-2"><div className="col-12"><SearchableSelect id="token-customer" label="Choose Existing Customer (optional)" options={masters.customers.map(row => ({ value: text(row.CUST_CODE), label: text(row.CUST_DTL || row.NAME || row.CUST_CODE) })).filter(option => option.value)} value="" disabled={!permission.canEdit} onChange={selectCustomer} placeholder="Select Customer"/></div>{field('Customer Name', 'CUSTOMER_NAME', true)}{field('Mobile No', 'MOBILE_NO', true, 'text', { maxLength: 10 })}{field('Aadhar No.', 'AADHAR_NO', true, 'text', { numeric: true, maxLength: 12, className: 'col-12' })}{imageField('Upload Aadhar Card', 'AadharImg', 'AADHAR_IMG')}<div className="col-12"><SearchableSelect id="token-project" label="Project" options={projectOptions} value={form.PROJECT_CODE} disabled={!permission.canEdit || loading} required onChange={changeProject} placeholder="Select Project"/></div><div className="col-12"><h6 className="token-section-title mt-2">Project Details</h6><div className="row g-1"><Value label="Mauja" value={selectedProject?.MAUJA}/><Value label="Khasara" value={selectedProject?.KHASARA}/><Value label="Taluka" value={selectedProject?.TALUKA}/><Value label="District" value={selectedProject?.DISTRICT}/></div></div></div></div></section></div>
      <div className="col-12 col-xl-4"><section className="card"><div className="card-header"><h5 className="card-title mb-0"><i className="ri-map-pin-line text-primary me-2" aria-hidden="true"/>Plot Details</h5></div><div className="card-body"><div className="mb-3"><SearchableSelect id="token-plot" label="Plot No." options={plotOptions} value={form.PLOT_NO} disabled={!permission.canEdit || !form.PROJECT_CODE || plotsLoading} required onChange={value => update('PLOT_NO', value)} placeholder={plotsLoading ? 'Loading plots…' : 'Select Plot'}/></div>{plotDetails && <>{[
          ['Plot Information', [['Measurement','MEASUREMENT'],['Area sq.mtr.','AREA_SQ_MTR'],['Area sq.ft.','AREA_SQ_FT'],['Rate','RATE']]],
          ['Payment Details', [['Total Cost','TOTAL_COST'],['Down Payment','DOWN_PAYMENT'],['Balance Amt.','BALANCE_AMOUNT'],['EMI Amount','EMI_AMOUNT'],['B.V.','BV_SHOW'],['Tenure','TENURE']]],
          ['Directions', [['East','EAST'],['West','WEST'],['North','NORTH'],['South','SOUTH']]]
        ].map(([title, fields]) => <div className="mb-2" key={title}><h6 className="token-section-title">{title}</h6><div className="row g-1">{fields.map(([label,key]) => <Value key={key} label={label} value={plotDetails[key]}/>)}</div></div>)}</>}{!plotDetails && <div className="small text-muted py-2">Select a plot to view its measurements, pricing and direction.</div>}</div></section></div>
      <div className="col-12 col-xl-4"><section className="card"><div className="card-header"><h5 className="card-title mb-0"><i className="ri-calendar-check-line text-primary me-2" aria-hidden="true"/>Booking Information</h5></div><div className="card-body"><div className="row g-2"><div className="col-12 col-md-6"><label className="form-label" htmlFor="token-status">Purchase / Status<span className="text-danger ms-1">*</span></label><input id="token-status" className="form-control form-control-sm" value="Token" disabled readOnly/></div>{field('Booking Date', 'BOOKING_DATE', true)}{field('Paid Amount', 'PAY_AMOUNT', form.SRNO === '0', 'number', { disabled: form.SRNO !== '0' })}{field('Token Expired Date', 'TOKEN_EXPIRED_DATE', true)}<div className="col-12 col-md-6"><label className="form-label" htmlFor="token-payby">Pay By<span className="text-danger ms-1">*</span></label><select id="token-payby" className="form-select form-select-sm" value={form.PAY_BY} disabled={!permission.canEdit} onChange={event => update('PAY_BY', event.target.value)}>{['Bank','Cheque','Phone Pay','Paytm','Smart Hub','RTGS','HDFC Bank','Card','Online'].map(value => <option key={value}>{value}</option>)}</select></div>{form.PAY_BY === 'Cheque' && field('Pay By Date', 'CHEQUE_DATE', true)}{field('Pay By Bank', 'CHQ_BANK')}{field(form.PAY_BY === 'Cheque' ? 'Cheque No' : 'UTR Number', 'UTR_NO', true)}{field('Receipt No', 'RECEIPT_NO', form.SRNO === '0')}{field('Remark', 'REMARK')}<div className="col-12"><SearchableSelect id="token-group" label="Group Name" options={groupOptions} value={form.GROUP_CODE} disabled={!permission.canEdit} required onChange={value => update('GROUP_CODE', value)} placeholder="Select Group"/></div>{field('Prepared By Name', 'PREPARED_BY_NAME', true)}{imageField('Prepared By Signature', 'preparedSignatureImg', 'PREPARED_BY_SIGN_IMG')}{imageField('Customer Signature', 'custSignatureImg', 'CUSTOMER_SIGN_IMG')}</div>{permission.canEdit && <div className="d-flex justify-content-end flex-wrap gap-2 pt-3 mt-3 border-top"><button className="btn btn-light btn-sm" type="button" onClick={reset} disabled={saving}>Cancel / Clear</button><button className="btn btn-primary btn-sm" type="submit" disabled={saving || loading || soldRecord}>{saving ? <><span className="spinner-border spinner-border-sm me-2"/>Saving…</> : form.SRNO === '0' ? 'Save Token Order' : 'Update Token Order'}</button></div>}</div></section></div></div>

    </form>
  </div></div>;
}
