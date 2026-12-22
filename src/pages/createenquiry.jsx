import React, { useEffect, useMemo, useState } from 'react';
import { useToastState } from '../utils/toastState.js';
import ReportTable from '../components/ReportTable.jsx';
import { getPagePermission } from '../services/pagePermission.js';
import { getEnquiryList, saveEnquiry } from '../services/sacchidanandApi.js';
import { confirmAction, showLoadingAlert } from '../utils/confirmation.js';

export const menuId = 39;
const text = value => value == null ? '' : String(value);
const normalize = row => Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key.toUpperCase(), value]));
const emptyForm = { name: '', mobile: '', email: '', occupation: '', purpose: '', budget: '', interested: '' };

export default function CreateenquiryPage({ companySelection, menuList = [] }) {
  const cpCode = text(companySelection?.selected?.code);
  const companyName = text(companySelection?.selected?.FULL_NAME || companySelection?.selected?.fullName || companySelection?.selected?.label || companySelection?.selected?.name);
  const permission = getPagePermission(menuList, menuId);
  const [form, setForm] = useState(emptyForm);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useToastState('', 'error');
  const [notice, setNotice] = useToastState('', 'success');
  const update = event => setForm(current => ({ ...current, [event.target.name]: event.target.value }));

  async function loadRows() {
    if (!cpCode || !permission.canView) return;
    setLoading(true); setError('');
    try { setRows((await getEnquiryList(cpCode)).map(normalize)); }
    catch (requestError) { setRows([]); setError(requestError.message || 'Unable to load enquiries.'); }
    finally { setLoading(false); }
  }
  useEffect(() => { setRows([]); setError(''); setNotice(''); loadRows(); }, [cpCode, permission.canView]);

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    const name = form.name.trim(); const mobile = form.mobile.trim();
    if (!name) return setError('Please enter name.');
    if (!/^\d{10}$/.test(mobile)) return setError('Enter a valid 10-digit mobile number.');
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) return setError('Enter a valid email address.');
    if (!await confirmAction(`Add enquiry for ${name}?`)) return;
    setSaving(true); setError(''); setNotice('');
    const closeLoading = showLoadingAlert('Saving enquiry...');
    try {
      const result = await saveEnquiry({ cpCode, name, mobile, email: form.email.trim(), occupation: form.occupation.trim(), purpose: form.purpose.trim(), budget: form.budget.trim(), interested: form.interested });
      setForm(emptyForm); setNotice(result?.message || 'Enquiry added successfully.'); await loadRows();
    } catch (requestError) { setError(requestError.message || 'Unable to save enquiry.'); }
    finally { closeLoading(); setSaving(false); }
  }

  const columns = useMemo(() => [
    { label: 'No.', key: 'SRNOXT' }, { label: 'Date', key: 'TTIME' }, { label: 'Name', key: 'NAME' },
    { label: 'Mobile No.', key: 'MOBILE_NO' }, { label: 'Email', key: 'EMAIL' }, { label: 'Occupation', key: 'OCCUPATION' },
    { label: 'Purpose', key: 'PURPOSE' }, { label: 'Budget', key: 'BUDGET' }, { label: 'Interested In', key: 'INTERSTED' }
  ], []);

  return <div className="page-content"><div className="container-fluid">
    <div className="d-flex align-items-center mb-3"><div><h4 className="mb-1">Create Enquiry</h4><p className="text-muted mb-0">Capture prospect details and review submitted enquiries.</p></div></div>
    {!cpCode && <div className="alert alert-warning">Select a company to manage enquiries.</div>}{cpCode && !permission.canView && <div className="alert alert-warning">You do not have permission to view Create Enquiry.</div>}
    {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}
    {cpCode && permission.canView && <div className="row g-3"><div className="col-12 col-xxl-4"><section className="card h-100"><div className="card-header"><h5 className="card-title mb-0">New Enquiry</h5></div><div className="card-body"><form onSubmit={submit}>
      <div className="mb-3"><label className="form-label" htmlFor="enquiry-name">Name <span className="text-danger" aria-hidden="true">*</span></label><input id="enquiry-name" name="name" className="form-control" maxLength={100} value={form.name} onChange={update} disabled={!permission.canEdit || saving} required/></div>
      <div className="mb-3"><label className="form-label" htmlFor="enquiry-mobile">Mobile No. <span className="text-danger" aria-hidden="true">*</span></label><input id="enquiry-mobile" name="mobile" inputMode="numeric" maxLength={10} className="form-control" value={form.mobile} onChange={event => update({ target: { name: 'mobile', value: event.target.value.replace(/\D/g, '').slice(0, 10) } })} disabled={!permission.canEdit || saving} required/></div>
      <div className="mb-3"><label className="form-label" htmlFor="enquiry-email">Email</label><input id="enquiry-email" name="email" type="email" maxLength={150} className="form-control" value={form.email} onChange={update} disabled={!permission.canEdit || saving}/></div>
      <div className="mb-3"><label className="form-label" htmlFor="enquiry-occupation">Occupation</label><input id="enquiry-occupation" name="occupation" maxLength={100} className="form-control" value={form.occupation} onChange={update} disabled={!permission.canEdit || saving}/></div>
      <div className="mb-3"><label className="form-label" htmlFor="enquiry-purpose">Purpose</label><input id="enquiry-purpose" name="purpose" maxLength={200} className="form-control" value={form.purpose} onChange={update} disabled={!permission.canEdit || saving}/></div>
      <div className="row g-2"><div className="col-6 mb-3"><label className="form-label" htmlFor="enquiry-budget">Budget</label><input id="enquiry-budget" name="budget" maxLength={100} className="form-control" value={form.budget} onChange={update} disabled={!permission.canEdit || saving}/></div><div className="col-6 mb-3"><label className="form-label" htmlFor="enquiry-interest">Interested In</label><select id="enquiry-interest" name="interested" className="form-select" value={form.interested} onChange={update} disabled={!permission.canEdit || saving}><option value="">Select</option><option>1 BHK</option><option>2 BHK</option><option>3 BHK</option></select></div></div>
      {permission.canEdit ? <button type="submit" className="btn btn-primary w-100" disabled={saving}>{saving ? 'Saving…' : <><i className="ri-user-add-line me-1"/>Add Enquiry</>}</button> : <div className="text-muted small">View only access</div>}
    </form></div></section></div><div className="col-12 col-xxl-8"><ReportTable title="Enquiry Details" rows={rows} columns={columns} loading={loading} emptyText="No enquiries found." companyName={companyName}/></div></div>}
  </div></div>;
}
