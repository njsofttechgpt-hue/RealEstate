import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { getPagePermission } from '../services/pagePermission.js';
import ReportTable from '../components/ReportTable.jsx';
import { useToastState } from '../utils/toastState.js';
import { confirmAction, showLoadingAlert } from '../utils/confirmation.js';
import PageHeading from '../components/PageHeading.jsx';
import {
  getReplaceChainPageData,
  lookupReplaceChainExecutive,
  saveReplaceChain,
  inactiveReplaceChain
} from '../services/sacchidanandApi.js';

export const menuId = 47;
const text = value => value == null ? '' : String(value);
const normalize = row => Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key.toUpperCase(), value]));
const blankExecutive = () => ({ username: '', detail: null });

export default function ExectivereplacechainPage({ companySelection, menuList = [] }) {
  const cpCode = text(companySelection?.selected?.code).trim();
  const permission = getPagePermission(menuList, menuId);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [lookupBusy, setLookupBusy] = useState('');
  const [saving, setSaving] = useState(false);
  const [inactivating, setInactivating] = useState('');
  const [member, setMember] = useState(blankExecutive);
  const [replacement, setReplacement] = useState(blankExecutive);
  const [error, setError] = useToastState('', 'error');
  const [notice, setNotice] = useToastState('', 'success');

  const loadRows = useCallback(async signal => {
    if (!cpCode || !permission.canView) return;
    setLoading(true);
    setError('');
    try {
      const result = await getReplaceChainPageData(cpCode, signal);
      if (signal?.aborted) return;
      if (result?.success === false) throw new Error(result.message || 'Unable to load replacement entries.');
      const data = result?.data ?? result;
      const list = data?.rows ?? data?.Rows;
      if (!Array.isArray(list)) throw new Error('Replacement entry response is invalid.');
      setRows(list.map(normalize));
    } catch (requestError) {
      if (!signal?.aborted) {
        setRows([]);
        setError(requestError.message || 'Unable to load replacement entries.');
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [cpCode, permission.canView, setError]);

  useEffect(() => {
    setRows([]);
    setMember(blankExecutive());
    setReplacement(blankExecutive());
    setError('');
    setNotice('');
    if (!cpCode || !permission.canView) return undefined;
    const controller = new AbortController();
    loadRows(controller.signal);
    return () => controller.abort();
  }, [cpCode, permission.canView, loadRows, setError, setNotice]);

  async function lookup(which) {
    const current = which === 'member' ? member : replacement;
    const username = current.username.trim();
    if (!username) {
      setError(`Enter the ${which === 'member' ? '' : 'replacement '}User ID.`);
      return;
    }
    setLookupBusy(which);
    setError('');
    setNotice('');
    if (which === 'member') setMember(value => ({ ...value, detail: null }));
    else setReplacement(value => ({ ...value, detail: null }));
    try {
      const result = await lookupReplaceChainExecutive(cpCode, username);
      const data = result?.data ?? result;
      const found = Array.isArray(data) && data.length ? normalize(data[0]) : null;
      if (!found || !text(found.MEMB_CODE).trim()) throw new Error(`No executive found for User ID "${username}".`);
      const selected = { username, detail: found };
      if (which === 'member') setMember(selected);
      else setReplacement(selected);
    } catch (requestError) {
      setError(requestError.message || 'Unable to find executive.');
    } finally {
      setLookupBusy('');
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (!permission.canEdit || saving) return;
    if (!member.detail) return setError('Find a valid User ID before submitting.');
    if (!replacement.detail) return setError('Find a valid replacement User ID before submitting.');
    const memberCode = text(member.detail.MEMB_CODE).trim();
    const replaceMemberCode = text(replacement.detail.MEMB_CODE).trim();
    if (memberCode === replaceMemberCode) return setError('User ID and replacement User ID must be different.');
    if (!await confirmAction('Are you sure you want to replace this executive in the chain?', { confirmButtonText: 'Yes, Update' })) return;

    setSaving(true);
    setError('');
    setNotice('');
    const closeLoading = showLoadingAlert('Updating executive chain...');
    try {
      const result = await saveReplaceChain(cpCode, memberCode, replaceMemberCode);
      setNotice(result?.message || 'Executive replacement saved successfully.');
      setMember(blankExecutive());
      setReplacement(blankExecutive());
      await loadRows();
    } catch (requestError) {
      setError(requestError.message || 'Unable to update executive chain.');
    } finally {
      closeLoading();
      setSaving(false);
    }
  }

  async function inactivate(row) {
    const srno = text(row.SRNO).trim();
    if (!permission.canEdit || !srno || inactivating) return;
    if (!await confirmAction('Are you sure you want to inactivate this entry from the chain?', { confirmButtonText: 'Yes, Inactivate', confirmButtonColor: '#dc3545' })) return;
    setInactivating(srno);
    setError('');
    setNotice('');
    const closeLoading = showLoadingAlert('Inactivating replacement entry...');
    try {
      const result = await inactiveReplaceChain(cpCode, srno);
      setNotice(result?.message || 'Replacement entry inactivated successfully.');
      await loadRows();
    } catch (requestError) {
      setError(requestError.message || 'Unable to inactivate replacement entry.');
    } finally {
      closeLoading();
      setInactivating('');
    }
  }

  const columns = useMemo(() => [
    { label: 'Sr No', key: 'SRNOXT' },
    { label: 'Date', key: 'TDTIME' },
    { label: 'User ID', key: 'USERNAME' },
    { label: 'Name', key: 'MEMB_NAME' },
    { label: 'Percentage', key: 'COMMPER' },
    { label: 'Replace User ID', key: 'RUSERNAME' },
    { label: 'Replace Name', key: 'RMEMB_NAME' },
    { label: 'Action', key: 'FLAG', render: row => {
      if (text(row.FLAG).toUpperCase() !== 'Y') return <span className="badge bg-danger-subtle text-danger">{text(row.SSTATUS || 'Inactive')}</span>;
      if (!permission.canEdit) return <span className="text-muted">View Only</span>;
      return <button type="button" className="btn btn-sm btn-info" disabled={Boolean(inactivating)} onClick={() => inactivate(row)}>
        {inactivating === text(row.SRNO) ? 'Please wait…' : 'Inactivate'}
      </button>;
    } }
  ], [permission.canEdit, inactivating]);

  const executiveSummary = (item, includePercentage = false) => item.detail && <div className="small text-muted mt-1">
    <span>{text(item.detail.MEMB_NAME)}</span>{includePercentage && <span> · Commission: {text(item.detail.COMMPER || '0')}%</span>}
  </div>;

  return <div className="page-content"><div className="container-fluid">
    <PageHeading title={permission.name || 'Executive Replace Chain'} subtitle="Replace an executive in the chain and review previous replacement entries." onRefresh={() => void loadRows()} refreshing={loading}/>
    {!cpCode && <div className="alert alert-warning">Select a company to view replacement entries.</div>}
    {cpCode && !permission.canView && <div className="alert alert-warning">You do not have permission to view Executive Replace Chain.</div>}
    {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}
    {notice && <div className="alert alert-success py-2" role="status">{notice}</div>}
    {cpCode && permission.canView && <>
      {permission.canEdit && <section className="card mb-3">
        <div className="card-header"><h5 className="card-title mb-0">Replace Executive</h5></div>
        <div className="card-body">
          <form className="row g-3 align-items-end" onSubmit={submit}>
            <div className="col-12 col-xl-5">
              <label className="form-label" htmlFor="replace-chain-member">User ID <span className="text-danger">*</span></label>
              <div className="input-group"><input id="replace-chain-member" className="form-control" value={member.username} placeholder="Enter User ID" autoComplete="off" onChange={event => setMember({ username: event.target.value, detail: null })} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); lookup('member'); } }} />
                <button type="button" className="btn btn-outline-primary" disabled={!member.username.trim() || Boolean(lookupBusy) || saving} onClick={() => lookup('member')}>{lookupBusy === 'member' ? 'Finding…' : 'Find'}</button></div>
              {executiveSummary(member, true)}
            </div>
            <div className="col-12 col-xl-5">
              <label className="form-label" htmlFor="replace-chain-target">Replace User ID <span className="text-danger">*</span></label>
              <div className="input-group"><input id="replace-chain-target" className="form-control" value={replacement.username} placeholder="Enter replacement User ID" autoComplete="off" onChange={event => setReplacement({ username: event.target.value, detail: null })} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); lookup('replacement'); } }} />
                <button type="button" className="btn btn-outline-primary" disabled={!replacement.username.trim() || Boolean(lookupBusy) || saving} onClick={() => lookup('replacement')}>{lookupBusy === 'replacement' ? 'Finding…' : 'Find'}</button></div>
              {executiveSummary(replacement)}
            </div>
            <div className="col-12 col-xl-2 d-grid"><button type="submit" className="btn btn-primary" disabled={saving || Boolean(lookupBusy) || !member.detail || !replacement.detail}>{saving ? 'Please wait…' : 'Submit'}</button></div>
          </form>
        </div>
      </section>}
      <ReportTable title="Executive Replace Details" rows={rows} columns={columns} rowKey="SRNO" loading={loading} emptyText="No executive replacement entries found." />
    </>}
  </div></div>;
}
