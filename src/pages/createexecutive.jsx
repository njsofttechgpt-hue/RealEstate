import React, { useEffect, useState } from 'react';
import { useToastState } from '../utils/toastState.js';
import { useLocation, useNavigate } from 'react-router-dom';
import { getCreateExecutivePageData, getExecutiveDownline, lookupExecutiveMobile, saveExecutive } from '../services/sacchidanandApi.js';
import { getPagePermission } from '../services/pagePermission.js';
import SearchableSelect from '../components/SearchableSelect.jsx';
import { confirmAction, showLoadingAlert } from '../utils/confirmation.js';

export const menuId = 13;
const emptyForm = () => ({ MEMB_CODE: '0', BRANCH_CODE: '', SPON_CODE: '', PLACEMENT: 'L', MEMB_NAME: '', MOBILE_NO: '', COMMPER: '', MPOSITION: '', STATE: '', CITY: '', PINCODE: '', ADDRESS: '', PASSWORD: '', ACCOUNT_NAME: '', BANKAC: '', IFSC: '', BANK_NAME: '', BANK_BRANCH: '', PAN_CARD_NO: '', TTYPE: '', DOB: '', TOP_LEADER_FLAG: 'N' });
const text = value => value == null ? '' : String(value);
const normalize = value => Object.fromEntries(Object.entries(value || {}).map(([key, item]) => [key.toUpperCase(), item]));
const valueFor = (record, key, aliases = []) => {
  for (const candidate of [key, ...aliases]) if (record[candidate] != null) return text(record[candidate]);
  return '';
};
const normalizePlacement = value => {
  const placement = text(value).trim().toUpperCase().replace(/[ _]/g, '-');
  if (['L', 'LEFT', 'A', 'GROUP-A'].includes(placement)) return 'L';
  if (['R', 'RIGHT', 'B', 'GROUP-B'].includes(placement)) return 'R';
  return '';
};
const number = value => Number.isFinite(Number(value)) ? Number(value) : 0;
const downlineColumns = [['REG_DATE', 'Date'], ['USERNAME', 'Username'], ['MEMB_NAME', 'Name'], ['MOBILE_NO', 'Mobile'], ['COMMPER', 'Commission (%)'], ['PLEFT', 'Group A'], ['PRIGHT', 'Group B']];

function DownlineTable({ title, rows, loading }) {
  return <section className="card h-100"><div className="card-header"><h5 className="card-title mb-0">{title} <span className="text-primary">Total - {rows.length}</span></h5></div><div className="card-body"><div className="table-responsive"><table className="table table-bordered table-striped table-hover align-middle text-nowrap mb-0"><thead><tr><th>Sr. No.</th>{downlineColumns.map(([, label]) => <th key={label}>{label}</th>)}</tr></thead><tbody>{rows.length ? rows.map((row, index) => <tr key={`${row.MEMB_CODE || row.USERNAME || index}`}><td>{index + 1}</td>{downlineColumns.map(([key]) => <td key={key}>{text(row[key])}</td>)}</tr>) : <tr><td colSpan={downlineColumns.length + 1} className="text-center text-muted py-3">{loading ? 'Loading downline...' : 'No downline members found.'}</td></tr>}</tbody></table></div></div></section>;
}

export default function CreateexecutivePage({ companySelection, menuList = [] }) {
  const location = useLocation();
  const navigate = useNavigate();
  const queryId = new URLSearchParams(location.search).get('id');
  const pathParts = location.pathname.split('/').filter(Boolean);
  const pathId = pathParts.length === 3 && pathParts[0].toLowerCase() === 'admin' && pathParts[1].toLowerCase() === 'createmember' ? pathParts[2] : '';
  const memberCode = text(location.state?.memberCode || pathId || queryId || '0');
  const cpCode = text(companySelection?.selected?.code);
  const { canView, canEdit: menuCanEdit, found } = getPagePermission(menuList, menuId);
  const canEdit = menuCanEdit && cpCode !== '0';
  const hasLoginMenu = Array.isArray(menuList) && menuList.length > 0;
  const [branches, setBranches] = useState([]);
  const [sponsors, setSponsors] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [team, setTeam] = useState(null);
  const [groupA, setGroupA] = useState([]);
  const [groupB, setGroupB] = useState([]);
  const [loading, setLoading] = useState(false);
  const [downlineLoading, setDownlineLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useToastState('', 'error');
  const [notice, setNotice] = useToastState('', 'success');
  const [mobileName, setMobileName] = useState('');
  const [refresh, setRefresh] = useState(0);
  const isEditing = memberCode !== '0';

  useEffect(() => {
    const controller = new AbortController();
    setBranches([]); setSponsors([]); setTeam(null); setGroupA([]); setGroupB([]); setError(''); setForm(emptyForm()); setMobileName('');
    if (!cpCode || !canView) { setLoading(false); return () => controller.abort(); }
    setLoading(true);
    getCreateExecutivePageData(cpCode, memberCode, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      const availableBranches = Array.isArray(result?.branches) ? result.branches.map(normalize) : [];
      const availableSponsors = Array.isArray(result?.sponsors) ? result.sponsors.map(normalize) : [];
      setBranches(availableBranches); setSponsors(availableSponsors);
      const record = normalize(result?.member);
      if (isEditing && !record.MEMB_CODE) throw new Error('Executive details were not returned for the requested ID.');
      const defaults = emptyForm();
      const values = Object.fromEntries(Object.keys(defaults).map(key => [key, valueFor(record, key, ({ MEMB_NAME:['MEMB_NAME','MEMBNAME','NAME'], SPON_CODE:['SPON_CODE','SPONCODE','SPON_CODE'], PINCODE:['PIN_CODE'], ADDRESS:['ADDRESS1'], COMMPER:['PERC'], PAN_CARD_NO:['PANNO_FORMNO'], DOB:['BIRTH_DATE'], BANK_NAME:['BANKNAME'], BANK_BRANCH:['BANKBRANCH'], TOP_LEADER_FLAG:['TOP_LEADER_FLAG'] })[key] || []) || defaults[key]]));
      values.MEMB_CODE = isEditing ? memberCode : '0';
      values.PLACEMENT = normalizePlacement(values.PLACEMENT);
      values.PASSWORD = '';
      if (!isEditing && !values.BRANCH_CODE) values.BRANCH_CODE = text(availableBranches[0]?.BRANCH_CODE);
      setForm({ ...defaults, ...values });
    }).catch(err => { if (!controller.signal.aborted) setError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [cpCode, canView, memberCode, refresh]);

  useEffect(() => {
    const controller = new AbortController();
    setTeam(null); setGroupA([]); setGroupB([]); setError(old => old && !old.startsWith('Unable to load senior') ? old : '');
    if (!cpCode || !canView || !form.SPON_CODE) { setDownlineLoading(false); return () => controller.abort(); }
    setDownlineLoading(true);
    getExecutiveDownline(cpCode, form.SPON_CODE, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      setTeam(normalize(result?.counts)); setGroupA(Array.isArray(result?.groupA) ? result.groupA.map(normalize) : []); setGroupB(Array.isArray(result?.groupB) ? result.groupB.map(normalize) : []);
    }).catch(err => { if (!controller.signal.aborted) setError(`Unable to load senior team details: ${err.message}`); })
      .finally(() => { if (!controller.signal.aborted) setDownlineLoading(false); });
    return () => controller.abort();
  }, [cpCode, canView, form.SPON_CODE]);

  const changeField = event => {
    const { name, value } = event.target;
    setForm(previous => ({ ...previous, [name]: name === 'IFSC' || name === 'TTYPE' || name === 'PAN_CARD_NO' ? value.toUpperCase() : value }));
  };
  async function submit(event) {
    event.preventDefault(); setError(''); setNotice('');
    if (!cpCode || !canEdit) { setError('Select a company and ensure you have edit permission.'); return; }
    if (!form.BRANCH_CODE.trim()) { setError('Select Branch.'); return; }
    if (!form.SPON_CODE.trim()) { setError('Select Senior.'); return; }
    if (!['L', 'R'].includes(form.PLACEMENT)) { setError('Choose Placement / Group.'); return; }
    if (!form.MEMB_NAME.trim()) { setError('Enter Executive Name.'); return; }
    if (!form.COMMPER.trim()) { setError('Enter Percentage.'); return; }
    if (form.MOBILE_NO.trim() && !/^\d{10}$/.test(form.MOBILE_NO.trim())) { setError('Enter a valid 10 digit Contact No.'); return; }
    if (form.PAN_CARD_NO.trim() && !/^[A-Z]{5}\d{4}[A-Z]$/.test(form.PAN_CARD_NO.trim().toUpperCase())) { setError('Enter a valid PAN Card No.'); return; }
    const action = isEditing ? 'update' : 'create';
    const confirmed = await confirmAction(`Are you sure to ${action} Executive on ${form.COMMPER}%?`, { confirmButtonText: `Yes, ${action}` });
    if (!confirmed) return;
    const body = new FormData();
    Object.entries(form).forEach(([key, value]) => body.append(key, value ?? ''));
    body.append('cpCode', cpCode);
    setSaving(true);
    const closeLoading = showLoadingAlert(`${isEditing ? 'Updating' : 'Saving'} executive...`);
    try {
      const result = await saveExecutive(body);
      setNotice(result?.message || `Executive ${isEditing ? 'updated' : 'added'} successfully.`);
      if (!isEditing) setForm({ ...emptyForm(), BRANCH_CODE: text(branches[0]?.BRANCH_CODE), PLACEMENT: 'L' });
      setRefresh(value => value + 1);
    } catch (err) { setError(err.message); }
    finally { closeLoading(); setSaving(false); }
  }
  async function lookupMobile() {
    setMobileName('');
    if (!/^\d{10}$/.test(form.MOBILE_NO.trim())) return;
    try {
      const result = await lookupExecutiveMobile(cpCode, form.MOBILE_NO.trim());
      setMobileName(text(result?.name));
    } catch (err) { setError(err.message); }
  }

  const countA = number(team?.PLEFT);
  const countB = number(team?.PRIGHT);
  const commission = text(team?.COMMPER || '0');
  if (!cpCode) return <div className="page-content"><div className="container-fluid"><div className="alert alert-warning">Select a company to manage executives.</div></div></div>;

  return <div className="page-content"><div className="container-fluid">
    <div className="row align-items-center mb-3"><div className="col"><h4 className="fs-17 fw-semibold mb-1">{isEditing ? 'Update Executive' : 'Create Executive'}</h4><p className="text-muted fs-12 mb-0">Create and manage executive placement, commission and bank details.</p></div><div className="col-auto"><button type="button" className="btn btn-soft-primary btn-sm" onClick={() => setRefresh(value => value + 1)} disabled={loading}><i className="ri-refresh-line me-1" />Refresh</button></div></div>
    {!canView && <div className="alert alert-warning">{!hasLoginMenu ? 'Login menu data is missing. Please sign in again.' : !found ? 'Create Executive (menu ID 13) is not present in your login menu.' : 'You do not have permission to view Create Executive.'}</div>}
    {error && <div className="alert alert-danger" role="alert">{error}<button type="button" className="btn btn-sm btn-outline-danger ms-2" onClick={() => setRefresh(value => value + 1)} disabled={loading}>Retry</button></div>}
    
    {loading && <div className="alert alert-info py-2">Loading executive details...</div>}
    {canView && <div className="row g-3 align-items-start">
      <div className="col-12 col-xxl-4"><section className="card"><div className="card-header"><h5 className="card-title mb-0">{isEditing ? 'Executive Details' : 'New Executive'}</h5></div><div className="card-body"><form onSubmit={submit} autoComplete="off"><div className="row g-3">
        <div className="col-12"><SearchableSelect id="exec-branch" label="Branch" options={branches.map(row => ({ value: text(row.BRANCH_CODE), label: text(row.NAME) }))} value={form.BRANCH_CODE} onChange={value => setForm(previous => ({ ...previous, BRANCH_CODE: value }))} placeholder="Select Branch" required /></div>
        <div className="col-12"><SearchableSelect id="exec-sponsor" label="Senior" options={sponsors.map(row => ({ value: text(row.MEMB_CODE), label: text(row.USERDTL || row.MEMB_NAME || row.MEMB_CODE) }))} value={form.SPON_CODE} onChange={value => setForm(previous => ({ ...previous, SPON_CODE: value }))} placeholder="Select Senior" required /></div>
        <div className="col-sm-6"><div className="alert alert-danger py-2 mb-0"><strong>Group-A</strong><span className="float-end fw-bold">{countA}</span></div></div><div className="col-sm-6"><div className="alert alert-danger py-2 mb-0"><strong>Group-B</strong><span className="float-end fw-bold">{countB}</span></div></div><div className="col-12"><div className="alert alert-danger py-2 mb-0"><strong>Commission Level</strong><span className="float-end fw-bold">{commission}%</span></div></div>
        <div className="col-sm-6"><label className="form-label" htmlFor="exec-placement">Placement / Group<span className="text-danger ms-1">*</span></label><select id="exec-placement" name="PLACEMENT" className="form-select form-select-sm" value={form.PLACEMENT} onChange={changeField} required><option value="">Choose Placement / Group</option><option value="L">Group-A</option><option value="R">Group-B</option></select></div>
        <div className="col-sm-6"><label className="form-label" htmlFor="exec-type">Type</label><input id="exec-type" name="TTYPE" className="form-control form-control-sm" maxLength={10} value={form.TTYPE} onChange={changeField} /></div>
        <div className="col-12"><label className="form-label" htmlFor="exec-name">Executive Name<span className="text-danger ms-1">*</span></label><input id="exec-name" name="MEMB_NAME" className="form-control form-control-sm" value={form.MEMB_NAME} onChange={changeField} required /></div>
        <div className="col-12"><label className="form-label d-flex justify-content-between" htmlFor="exec-mobile">Contact No.<span className="text-success small">{mobileName}</span></label><input id="exec-mobile" name="MOBILE_NO" className="form-control form-control-sm" inputMode="numeric" maxLength={10} value={form.MOBILE_NO} onChange={changeField} onBlur={lookupMobile} /></div>
        <div className="col-sm-6"><label className="form-label" htmlFor="exec-percentage">Percentage (%)<span className="text-danger ms-1">*</span></label><input id="exec-percentage" name="COMMPER" className="form-control form-control-sm" inputMode="decimal" value={form.COMMPER} onChange={changeField} required /></div>
        <div className="col-sm-6"><label className="form-label" htmlFor="exec-designation">Designation</label><input id="exec-designation" name="MPOSITION" className="form-control form-control-sm" value={form.MPOSITION} onChange={changeField} /></div>
        <div className="col-sm-6"><label className="form-label" htmlFor="exec-pincode">Zip / Postal Code</label><input id="exec-pincode" name="PINCODE" className="form-control form-control-sm" maxLength={6} value={form.PINCODE} onChange={changeField} /></div>
        <div className="col-sm-6"><label className="form-label" htmlFor="exec-dob">Date of Birth</label><input id="exec-dob" name="DOB" type="text" className="form-control form-control-sm" placeholder="DD/MM/YYYY" value={form.DOB} onChange={changeField} /></div>
        <div className="col-12"><label className="form-label" htmlFor="exec-address">Address</label><textarea id="exec-address" name="ADDRESS" rows={2} className="form-control form-control-sm" value={form.ADDRESS} onChange={changeField} /></div>
        <div className="col-12"><label className="form-label" htmlFor="exec-password">Password</label><input id="exec-password" name="PASSWORD" type="password" className="form-control form-control-sm" autoComplete="new-password" placeholder={isEditing ? 'Leave blank to keep current password' : 'Enter password'} value={form.PASSWORD} onChange={changeField} /></div>
        <div className="col-12"><label className="form-label" htmlFor="exec-account-name">A/c Holder Name</label><input id="exec-account-name" name="ACCOUNT_NAME" className="form-control form-control-sm text-uppercase" value={form.ACCOUNT_NAME} onChange={changeField} /></div>
        <div className="col-12"><label className="form-label" htmlFor="exec-account-no">A/c No.</label><input id="exec-account-no" name="BANKAC" className="form-control form-control-sm" value={form.BANKAC} onChange={changeField} /></div>
        <div className="col-12"><label className="form-label" htmlFor="exec-ifsc">IFSC</label><input id="exec-ifsc" name="IFSC" className="form-control form-control-sm text-uppercase" maxLength={11} value={form.IFSC} onChange={changeField} /></div>
        <div className="col-sm-6"><label className="form-label" htmlFor="exec-bank">Bank Name</label><input id="exec-bank" name="BANK_NAME" className="form-control form-control-sm" value={form.BANK_NAME} onChange={changeField} /></div>
        <div className="col-sm-6"><label className="form-label" htmlFor="exec-bank-branch">Bank Branch</label><input id="exec-bank-branch" name="BANK_BRANCH" className="form-control form-control-sm" value={form.BANK_BRANCH} onChange={changeField} /></div>
        <div className="col-12"><label className="form-label" htmlFor="exec-pan">PAN Card No.</label><input id="exec-pan" name="PAN_CARD_NO" className="form-control form-control-sm text-uppercase" maxLength={10} value={form.PAN_CARD_NO} onChange={changeField} /></div>
        <div className="col-12 d-flex gap-2"><button className="btn btn-primary btn-sm flex-grow-1" type="submit" disabled={saving || loading}>{saving ? 'Saving...' : isEditing ? 'Update Executive' : 'Create Executive'}</button>{isEditing && <button className="btn btn-light btn-sm" type="button" onClick={() => navigate('/createexecutive')} disabled={saving}>New</button>}
</div>
      </div></form></div></section></div>
      <div className="col-12 col-xxl-8"><div className="row g-3 mb-3"><div className="col-sm-4"><div className="alert alert-primary mb-0"><span className="d-block small">Selected Senior</span><strong>{sponsors.find(item => text(item.MEMB_CODE) === form.SPON_CODE)?.USERDTL || form.SPON_CODE || '—'}</strong></div></div><div className="col-sm-4"><div className="alert alert-success mb-0"><span className="d-block small">Group-A total</span><strong>{countA}</strong></div></div><div className="col-sm-4"><div className="alert alert-info mb-0"><span className="d-block small">Group-B total</span><strong>{countB}</strong></div></div></div><div className="row g-3"><div className="col-12"><DownlineTable title="Executive Downline - Group A" rows={groupA} loading={downlineLoading} /></div><div className="col-12"><DownlineTable title="Executive Downline - Group B" rows={groupB} loading={downlineLoading} /></div></div></div>
    </div>}
  </div></div>;
}
