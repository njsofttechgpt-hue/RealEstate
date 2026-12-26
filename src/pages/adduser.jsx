import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useToastState } from '../utils/toastState.js';
import ExcelJS from 'exceljs';
import { getAddUserPageData, getAdminUserList, saveAdminUser } from '../services/sacchidanandApi.js';
import { getPagePermission } from '../services/pagePermission.js';
import { confirmAction, showLoadingAlert } from '../utils/confirmation.js';
import PageHeading from '../components/PageHeading.jsx';

export const menuId = 35;
const dashboardMenuId = '4';
const text = value => value == null ? '' : String(value);
const compareValue = value => {
  const normalized = text(value).trim();
  if (/^-?\d+(\.\d+)?$/.test(normalized)) return Number(normalized);
  const date = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(normalized);
  if (date) return new Date(Number(date[3]), Number(date[2]) - 1, Number(date[1])).getTime();
  return normalized.toLocaleLowerCase();
};
const norm = row => Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key.toUpperCase(), value]));
const emptyUser = () => ({ ADCODE: '0', NAME: '', MOBILE_NO: '', USERNAME: '', MPWD: '', TTYPE: 'ADMIN', TEMPF: 'N' });
const checked = value => ['Y', 'YES', 'TRUE', 'CHECKED', 'ON'].includes(text(value).trim().toUpperCase());

export default function AdduserPage({ companySelection, menuList = [] }) {
  const cpCode = text(companySelection?.selected?.code);
  const permission = getPagePermission(menuList, menuId);
  const pageTitle = permission.name || 'Add User';
  const canEdit = Boolean(permission.canEdit && cpCode && cpCode !== '0');
  const modalRequest = useRef(null);
  const [user, setUser] = useState(emptyUser);
  const [menus, setMenus] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [selectedCompanies, setSelectedCompanies] = useState([]);
  const [pageLoading, setPageLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState('add');
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pageError, setPageError] = useToastState('', 'error');
  const [notice, setNotice] = useToastState('', 'success');
  const [userRows, setUserRows] = useState([]);
  const [userFilter, setUserFilter] = useState('All');
  const [tableSearch, setTableSearch] = useState('');
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [sortConfig, setSortConfig] = useState({ key: 'REG_DATE', direction: 'desc' });
  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useToastState('', 'error');
  const [permissions, setPermissions] = useState({});
  const [pagePermissionSearch, setPagePermissionSearch] = useState('');

  const loadPage = useCallback(async (id, signal) => {
    setPageLoading(true); setPageError('');
    try {
      const result = await getAddUserPageData(cpCode, id, signal);
      if (signal?.aborted) return false;
      const loadedMenus = (result.menus || []).map(norm);
      setUser(id === '0' ? emptyUser() : { ...emptyUser(), ...Object.fromEntries(Object.entries(norm(result.user || {})).filter(([key]) => !['MPWD', 'PASSWORD', 'PWD'].includes(key))), ADCODE: id, MPWD: '' });
      setMenus(loadedMenus);
      const companyRows = (result.companies || []).map(norm);
      if (result.master && !companyRows.some(row => text(row.CPCODE) === '0')) companyRows.unshift({ CPCODE: '0', NAME: "All Companies", FULL_NAME: '' });
      setCompanies(companyRows);
      setSelectedCompanies(id === '0' ? [] : (result.selectedCompanies || []).map(text));
      const matrix = {};
      for (const row of loadedMenus) {
        const idValue = text(row.M_ID);
        matrix[idValue] = { view: idValue === dashboardMenuId || checked(row.VIEW_CHECKED || row.CAN_VIEW), edit: checked(row.EDIT_CHECKED || row.CAN_EDIT), delete: checked(row.DELETE_CHECKED || row.CAN_DELETE) };
      }
      setPermissions(matrix);
      return true;
    } catch (requestError) {
      if (requestError?.name !== 'AbortError' && !signal?.aborted) setPageError(requestError.message || 'Unable to load the user form.');
      return false;
    } finally { if (!signal?.aborted) setPageLoading(false); }
  }, [cpCode]);

  const loadUsers = useCallback(async (signal) => {
    setListLoading(true);
    setListError('');
    try {
      const result = await getAdminUserList(signal);
      if (signal?.aborted) return;
      const rows = Array.isArray(result) ? result : result?.data?.rows ?? result?.data ?? result?.rows;
      if (!Array.isArray(rows) || rows.some(row => !row || Array.isArray(row) || typeof row !== 'object')) {
        throw new Error('Invalid user list response from the API.');
      }
      setUserRows(rows.map(row => Object.fromEntries(Object.entries(norm(row)).filter(([key]) => !['MPWD', 'PASSWORD', 'PWD', 'PASSWORD_HASH'].includes(key)))));
    } catch (requestError) {
      if (requestError?.name !== 'AbortError' && !signal?.aborted) {
        setUserRows([]);
        setListError(requestError.message || 'Unable to load users.');
      }
    } finally {
      if (!signal?.aborted) setListLoading(false);
    }
  }, []);
  useEffect(() => { if (!permission.canView) return undefined; const controller = new AbortController(); void loadUsers(controller.signal); return () => controller.abort(); }, [permission.canView, loadUsers]);

  useEffect(() => () => modalRequest.current?.abort(), []);

  const filteredUsers = useMemo(() => {
    const query = tableSearch.trim().toLocaleLowerCase();
    return userRows.filter(row => {
      const statusMatches = userFilter === 'All' || (userFilter === 'Blocked' ? text(row.SSTATUS).toLowerCase() === 'blocked' : text(row.SSTATUS).toLowerCase() !== 'blocked');
      const searchMatches = !query || ['REG_DATE', 'USERNAME', 'NAME', 'MOBILE_NO', 'TTYPE', 'SSTATUS'].some(key => text(row[key]).toLocaleLowerCase().includes(query));
      return statusMatches && searchMatches;
    }).sort((left, right) => {
      const comparison = compareValue(left[sortConfig.key]) < compareValue(right[sortConfig.key]) ? -1 : compareValue(left[sortConfig.key]) > compareValue(right[sortConfig.key]) ? 1 : 0;
      return sortConfig.direction === 'asc' ? comparison : -comparison;
    });
  }, [userRows, userFilter, tableSearch, sortConfig]);
  const pageCount = Math.max(1, Math.ceil(filteredUsers.length / pageSize));
  const pageNumbers = Array.from({ length: Math.min(5, pageCount) }, (_, index) => Math.max(1, Math.min(pageCount - 4, currentPage - 2)) + index);
  const pageStart = (currentPage - 1) * pageSize;
  const visibleUsers = filteredUsers.slice(pageStart, pageStart + pageSize);
  useEffect(() => { setCurrentPage(page => Math.min(page, pageCount)); }, [pageCount]);
  const permissionCounts = useMemo(() => menus.reduce((counts, row) => {
    const state = permissions[text(row.M_ID)] || {};
    for (const key of ['view', 'edit', 'delete']) if (state[key]) counts[key]++;
    return counts;
  }, { view: 0, edit: 0, delete: 0 }), [menus, permissions]);
  const selectedMenuCount = permissionCounts.view;
  const filteredMenus = useMemo(() => menus.filter(row =>
    text(row.M_NAME).toLowerCase().includes(pagePermissionSearch.trim().toLowerCase())
  ), [menus, pagePermissionSearch]);
  function sortBy(key) {
    setSortConfig(current => current.key === key ? { key, direction: current.direction === 'asc' ? 'desc' : 'asc' } : { key, direction: 'asc' });
    setCurrentPage(1);
  }
  function updatePermission(id, key, value) {
    setPermissions(current => {
      const next = { ...current, [id]: { ...(current[id] || {}), [key]: value } };
      if (key !== 'view' && value) next[id].view = true;
      if (key === 'view' && !value) { next[id].edit = false; next[id].delete = false; }
      return next;
    });
  }
  function setAllPermissions(kind, value) {
    setPermissions(current => Object.fromEntries(Object.entries(current).map(([id, state]) => {
      const next = { ...state, [kind]: value };
      if (kind === 'view' && !value) { next.edit = false; next.delete = false; }
      if ((kind === 'edit' || kind === 'delete') && value) next.view = true;
      if (id === dashboardMenuId) next.view = true;
      return [id, next];
    })));
  }
  function chooseCompany(event) {
    const values = Array.from(event.target.selectedOptions, option => option.value);
    setSelectedCompanies(values.includes('0') ? ['0'] : values.filter(value => value !== '0'));
  }
  async function openUserModal(id = '0') {
    if (!canEdit || saving) return;
    if (!cpCode) return setPageError('Select a company before managing users.');
    modalRequest.current?.abort();
    const controller = new AbortController();
    modalRequest.current = controller;
    setPageError(''); setModalMode(id === '0' ? 'add' : 'edit'); setShowPassword(false); setPagePermissionSearch(''); setModalOpen(true);
    {
      setUser(emptyUser()); setMenus([]); setCompanies([]); setSelectedCompanies([]); setPermissions({});
    }
    const loaded = await loadPage(id, controller.signal);
    if (!loaded && !controller.signal.aborted) setModalOpen(false);
  }
  function closeUserModal(force = false) {
    if (saving && force !== true) return;
    modalRequest.current?.abort();
    setPageLoading(false);
    setModalOpen(false); setModalMode('add'); setShowPassword(false); setPageError('');
    setUser(emptyUser()); setMenus([]); setCompanies([]); setSelectedCompanies([]); setPermissions({});
  }
  useEffect(() => {
    if (!modalOpen) return undefined;
    function preventCloseWhileSaving(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!saving) closeUserModal();
      }
    }
    document.addEventListener('keydown', preventCloseWhileSaving);
    return () => document.removeEventListener('keydown', preventCloseWhileSaving);
  }, [modalOpen, saving]);

  async function submit(event) {
    event.preventDefault(); setPageError(''); setNotice('');
    if (!cpCode) { setPageError('Select a company before saving users.'); return; }
    if (!canEdit) { setPageError('You do not have permission to save users.'); return; }
    if (!user.NAME.trim()) return setPageError('Please enter fullname');
    if (!user.USERNAME.trim()) return setPageError('Please enter Username');
    if (user.USERNAME.trim().length > 50) return setPageError('Username cannot exceed 50 characters.');
    if (modalMode === 'add' && !user.MPWD.trim()) return setPageError('Please enter password');
    if (user.MPWD.length > 50) return setPageError('Password cannot exceed 50 characters.');
    if (user.MOBILE_NO && !/^\d{1,10}$/.test(user.MOBILE_NO)) return setPageError('Enter a valid mobile number of up to 10 digits.');
    if (!selectedCompanies.length) return setPageError('Please select at least one company');
    if (!selectedMenuCount) return setPageError('Please give at least one View permission');
    if (!await confirmAction(`Are you sure you want to ${user.ADCODE === '0' ? 'add' : 'update'} user [${user.NAME}]?`, { confirmButtonText: `Yes, ${user.ADCODE === '0' ? 'Save' : 'Update'}` })) return;
    const form = {
      ADCODE: user.ADCODE || '0', FULL_NAME: user.NAME.trim(), MOBILE_NO: user.MOBILE_NO, USERNAME: user.USERNAME.trim(),
      PASSWORD: user.MPWD, TYPE: user.TTYPE, TEMPF: user.TEMPF, CPCODES: selectedCompanies,
      MENU_ID: menus.map(row => text(row.M_ID))
    };
    for (const [id, state] of Object.entries(permissions)) {
      if (state.view) form[`VIEW_${id}`] = 'on';
      if (state.edit) form[`EDIT_${id}`] = 'on';
      if (state.delete) form[`DELETE_${id}`] = 'on';
    }
    setSaving(true);
    const closeLoading = showLoadingAlert(`${user.ADCODE === '0' ? 'Saving' : 'Updating'} user...`);
    try {
      const result = await saveAdminUser(cpCode, form);
      const successMessage = result?.message || 'User saved successfully.';
      closeUserModal(true);
      setNotice(successMessage);
      await loadUsers();
    } catch (requestError) { setPageError(requestError.message || 'Unable to save the user.'); }
    finally { closeLoading(); setSaving(false); }
  }

  if (!permission.canView) return <div className="page-content"><div className="container-fluid"><div className="alert alert-warning">You do not have permission to view Add User.</div></div></div>;
  const heading = modalMode === 'edit' ? 'Update User' : 'Add User';
  return <div className="page-content"><div className="container-fluid">
    <PageHeading
      title={pageTitle}
      subtitle="Manage administrator users, companies and page permissions."
      onRefresh={() => void loadUsers()}
      refreshing={listLoading}
      actions={<button type="button" className="btn btn-primary btn-sm" onClick={() => { setNotice(''); void openUserModal(); }} disabled={!canEdit}><i className="ri-add-line me-1"/>Add User</button>}
    />
    {pageError && !modalOpen && <div className="alert alert-danger" role="alert">{pageError}</div>}
    
    <div className="card">
      <div className="card-header d-flex align-items-center justify-content-between gap-2 flex-wrap py-3">
        <h5 className="card-title mb-0"><i className="ri-user-settings-line me-2 text-primary" aria-hidden="true" />User List <small className="text-muted fw-normal">({filteredUsers.length} of {userRows.length} records)</small></h5>
        <div className="d-flex align-items-center gap-2 flex-wrap">
          <select aria-label="User status" className="form-select form-select-sm w-auto" value={userFilter} onChange={event => { setUserFilter(event.target.value); setCurrentPage(1); }}><option value="All">All Users</option><option value="Active">Active Users</option><option value="Blocked">Blocked Users</option></select>
          <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => void loadUsers()} disabled={listLoading}>Refresh</button>
        </div>
        <div className="d-flex gap-2 flex-wrap justify-content-end">
          <button type="button" className="btn btn-soft-info btn-sm" onClick={async () => { try { await navigator.clipboard.writeText(filteredUsers.map(row => [row.REG_DATE, row.USERNAME, row.NAME, row.MOBILE_NO, row.TTYPE, row.SSTATUS].map(text).join('\t')).join('\n')); } catch { setListError('Clipboard access is unavailable in this browser.'); } }} disabled={!filteredUsers.length}><i className="ri-file-copy-line me-1" aria-hidden="true" />Copy</button>
          <button type="button" className="btn btn-soft-success btn-sm" onClick={async () => { try { const workbook = new ExcelJS.Workbook(); const sheet = workbook.addWorksheet('Users'); sheet.addRow(['Date', 'Username', 'Name', 'Mobile No', 'Type', 'Block']); filteredUsers.forEach(row => sheet.addRow([text(row.REG_DATE), text(row.USERNAME), text(row.NAME), text(row.MOBILE_NO), text(row.TTYPE), text(row.SSTATUS)])); const buffer = await workbook.xlsx.writeBuffer(); const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); link.download = 'user-list.xlsx'; link.click(); URL.revokeObjectURL(link.href); } catch (error) { setListError(error.message || 'Unable to export users.'); } }} disabled={!filteredUsers.length}><i className="ri-file-excel-2-line me-1" aria-hidden="true" />Excel</button>
          <button type="button" className="btn btn-soft-info btn-sm" onClick={() => { const escape = value => `"${text(value).replace(/"/g, '""')}"`; const csv = [['Date', 'Username', 'Name', 'Mobile No', 'Type', 'Block'], ...filteredUsers.map(row => [row.REG_DATE, row.USERNAME, row.NAME, row.MOBILE_NO, row.TTYPE, row.SSTATUS])].map(row => row.map(escape).join(',')).join('\r\n'); const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); link.download = 'user-list.csv'; link.click(); URL.revokeObjectURL(link.href); }} disabled={!filteredUsers.length}>Export CSV</button>
          <button type="button" className="btn btn-soft-secondary btn-sm" onClick={() => window.print()} disabled={!filteredUsers.length}><i className="ri-printer-line me-1" aria-hidden="true" />Print</button>
        </div>
      </div>
      {listError && <div className="alert alert-danger m-3" role="alert">{listError}</div>}
      <div className="card-body">
        <div className="d-flex align-items-center justify-content-between flex-wrap gap-3 mb-3">
          <div className="d-flex align-items-center flex-wrap gap-3">
            <div className="input-group input-group-sm" style={{ width: 260, maxWidth: '100%' }}><span className="input-group-text bg-transparent"><i className="ri-search-line" aria-hidden="true" /></span><input type="search" className="form-control" aria-label="Search users table" placeholder="Search table..." value={tableSearch} onChange={event => { setTableSearch(event.target.value); setCurrentPage(1); }} /></div>
            <div className="d-flex align-items-center gap-2"><label className="small text-muted text-nowrap mb-0" htmlFor="admin-user-page-size">Rows per page</label><select id="admin-user-page-size" className="form-select form-select-sm w-auto" value={pageSize} onChange={event => { setPageSize(Number(event.target.value)); setCurrentPage(1); }}>{[10, 25, 50, 100].map(size => <option key={size} value={size}>{size}</option>)}</select></div>
          </div>
          <span className="small text-muted text-nowrap">Showing {filteredUsers.length ? pageStart + 1 : 0}–{Math.min(pageStart + pageSize, filteredUsers.length)} of {filteredUsers.length} entries{filteredUsers.length !== userRows.length ? ` (filtered from ${userRows.length})` : ''}</span>
        </div>
        <div className="table-responsive">
          <table className="table table-sm table-bordered table-striped table-hover align-middle mb-0"><thead className="table-light"><tr>
            <th scope="col">Sr/No</th>{[['REG_DATE', 'Date'], ['USERNAME', 'Username'], ['NAME', 'Name'], ['MOBILE_NO', 'Mobile No'], ['TTYPE', 'Type'], ['SSTATUS', 'Block']].map(([key, label]) => <th key={key} scope="col" aria-sort={sortConfig.key === key ? (sortConfig.direction === 'asc' ? 'ascending' : 'descending') : 'none'}><button type="button" className="btn btn-link btn-sm p-0 text-reset text-decoration-none fw-semibold" onClick={() => sortBy(key)}>{label}{sortConfig.key === key ? (sortConfig.direction === 'asc' ? ' ↑' : ' ↓') : ' ↕'}</button></th>)}<th scope="col">Actions</th>
          </tr></thead><tbody>
            {listLoading ? <tr><td colSpan="8" className="text-center p-4"><span className="spinner-border spinner-border-sm me-2" role="status" />Loading users…</td></tr> : visibleUsers.length ? visibleUsers.map((row, index) => <tr key={text(row.ADCODE)}><td>{pageStart + index + 1}</td><td>{text(row.REG_DATE)}</td><td>{text(row.USERNAME)}</td><td>{text(row.NAME)}</td><td>{text(row.MOBILE_NO)}</td><td>{text(row.TTYPE)}</td><td><span className={`badge ${text(row.SSTATUS).toLowerCase() === 'blocked' ? 'bg-danger' : 'bg-success'}`}>{text(row.SSTATUS).toLowerCase() === 'blocked' ? 'Blocked' : 'Not Block'}</span></td><td><button type="button" className="btn btn-sm btn-primary" onClick={() => { setNotice(''); void openUserModal(text(row.ADCODE)); }} disabled={!canEdit}>Edit</button></td></tr>) : <tr><td colSpan="8" className="text-center text-muted py-4">{tableSearch.trim() ? 'No matching users found.' : 'No users found.'}</td></tr>}
          </tbody></table>
        </div>
        <nav className="d-flex justify-content-end mt-3" aria-label="User list pages"><ul className="pagination pagination-sm flex-wrap mb-0">
          <li className={`page-item ${currentPage <= 1 ? 'disabled' : ''}`}><button type="button" className="page-link" onClick={() => setCurrentPage(1)} disabled={currentPage <= 1}>First</button></li>
          <li className={`page-item ${currentPage <= 1 ? 'disabled' : ''}`}><button type="button" className="page-link" onClick={() => setCurrentPage(page => Math.max(1, page - 1))} disabled={currentPage <= 1}>Prev</button></li>
          {pageNumbers.map(page => <li key={page} className={`page-item ${currentPage === page ? 'active' : ''}`}><button type="button" className="page-link" aria-current={currentPage === page ? 'page' : undefined} onClick={() => setCurrentPage(page)}>{page}</button></li>)}
          <li className={`page-item ${currentPage >= pageCount ? 'disabled' : ''}`}><button type="button" className="page-link" onClick={() => setCurrentPage(page => Math.min(pageCount, page + 1))} disabled={currentPage >= pageCount}>Next</button></li>
          <li className={`page-item ${currentPage >= pageCount ? 'disabled' : ''}`}><button type="button" className="page-link" onClick={() => setCurrentPage(pageCount)} disabled={currentPage >= pageCount}>Last</button></li>
        </ul></nav>
      </div>
    </div>

    {modalOpen && <div className="modal d-block" role="dialog" aria-modal="true" aria-labelledby="add-user-modal-title" tabIndex="-1" style={{ backgroundColor: 'rgba(0, 0, 0, 0.5)', overflowY: 'auto' }} onMouseDown={event => { if (event.target === event.currentTarget) closeUserModal(); }}>
      <div className="modal-dialog modal-xl modal-dialog-centered modal-dialog-scrollable" style={{ maxWidth: 'min(1120px, 96vw)', margin: '2vh auto', height: '96vh' }}>
        <div className="modal-content border-0 shadow" style={{ maxHeight: '96vh', overflow: 'hidden' }}>
          <div className="modal-header border-bottom flex-shrink-0"><h5 className="modal-title" id="add-user-modal-title">{heading}</h5><button type="button" className="btn-close" aria-label="Close" onClick={() => closeUserModal()} disabled={saving} /></div>
          <form id="frmfile" autoComplete="off" onSubmit={submit} className="d-flex flex-column" style={{ minHeight: 0, overflow: 'hidden' }}>
            <div className="modal-body" style={{ minHeight: 0, overflowY: 'auto' }}>
              {pageError && <div className="alert alert-danger" role="alert">{pageError}</div>}
              {pageLoading ? <div className="text-center p-5"><span className="spinner-border me-2" role="status" />Loading user details…</div> : <div className="row g-3">
                <div className="col-xl-5 col-lg-5"><div className="card border shadow-none mb-0">
                  <div className="card-header py-2"><h6 className="card-title mb-0">User Details</h6></div>
                  <div className="card-body p-3"><input type="hidden" name="ADCODE" id="ADCODE" value={user.ADCODE || '0'} />
                    <div className="mb-2"><label className="form-label" htmlFor="FULL_NAME">Full Name <span className="text-danger">*</span></label><input type="text" className="form-control form-control-sm" maxLength="100" name="FULL_NAME" id="FULL_NAME" value={user.NAME || ''} placeholder="Enter Full Name" onChange={event => setUser(current => ({ ...current, NAME: event.target.value }))} disabled={!canEdit} /></div>
                    <div className="mb-2"><label className="form-label" htmlFor="MOBILE_NO">Mobile No</label><input type="tel" className="form-control form-control-sm" maxLength="10" name="MOBILE_NO" id="MOBILE_NO" value={user.MOBILE_NO || ''} placeholder="Enter Mobile No" onChange={event => setUser(current => ({ ...current, MOBILE_NO: event.target.value.replace(/\D/g, '').slice(0, 10) }))} disabled={!canEdit} /></div>
                    <div className="mb-2"><label className="form-label" htmlFor="USERNAME">Username <span className="text-danger">*</span></label><input type="text" className="form-control form-control-sm" maxLength="50" name="USERNAME" id="USERNAME" value={user.USERNAME || ''} placeholder="Enter Username" onChange={event => setUser(current => ({ ...current, USERNAME: event.target.value.replace(/\s/g, '') }))} disabled={!canEdit} /></div>
                    <div className="mb-2"><label className="form-label" htmlFor="PASSWORD">{modalMode === 'edit' ? 'New Password (optional)' : <>Password <span className="text-danger">*</span></>}</label><div className="input-group input-group-sm"><input type={showPassword ? 'text' : 'password'} className="form-control form-control-sm" maxLength="50" name="PASSWORD" id="PASSWORD" autoComplete="new-password" value={user.MPWD || ''} placeholder={modalMode === 'edit' ? 'Leave blank to keep current password' : 'Enter Password'} onChange={event => setUser(current => ({ ...current, MPWD: event.target.value.replace(/\s/g, '') }))} disabled={!canEdit} /><button type="button" className="btn btn-outline-secondary" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(value => !value)} disabled={!canEdit}>{showPassword ? 'Hide' : 'Show'}</button></div>{modalMode === 'edit' && <small className="text-muted">Leave blank to keep the current password. Existing passwords are not shown.</small>}</div>
                    <div className="mb-2"><label className="form-label" htmlFor="TYPE">Type <span className="text-danger">*</span></label><select className="form-select form-select-sm" name="TYPE" id="TYPE" value={user.TTYPE || 'ADMIN'} onChange={event => setUser(current => ({ ...current, TTYPE: event.target.value }))} disabled={!canEdit}><option value="ADMIN">Other</option><option value="AGENT">Agent</option></select></div>
                    <div className="mb-2"><label className="form-label" htmlFor="TEMPF">Block <span className="text-danger">*</span></label><select className="form-select form-select-sm" name="TEMPF" id="TEMPF" value={user.TEMPF || 'N'} onChange={event => setUser(current => ({ ...current, TEMPF: event.target.value }))} disabled={!canEdit}><option value="N">No</option><option value="Y">Yes</option></select></div>
                    <div className="mb-2"><label className="form-label" htmlFor="CPCODES">Company Permission <span className="text-danger">*</span></label><select className="form-select form-select-sm" name="CPCODES" id="CPCODES" multiple value={selectedCompanies} onChange={chooseCompany} disabled={!canEdit} size={Math.min(4, Math.max(2, companies.length))}>{companies.some(row => text(row.CPCODE) === '0') && <option value="0">All Companies</option>}{companies.filter(row => text(row.CPCODE) !== '0').map(row => <option key={text(row.CPCODE)} value={text(row.CPCODE)}>{text(row.NAME)}{row.FULL_NAME ? ` (${text(row.FULL_NAME)})` : ''}</option>)}</select><small className="text-muted">Select one or more companies, or All Companies.</small></div>
                  </div>
                </div></div>
                <div className="col-xl-7 col-lg-7"><div className="card border shadow-none mb-0">
                  <div className="card-header py-2 d-flex align-items-center justify-content-between gap-2 flex-wrap"><h6 className="card-title mb-0">Page Permission <span className="text-muted fw-normal">({menus.length})</span></h6><div className="d-flex gap-2 flex-wrap"><button type="button" id="btnAllView" className="btn btn-sm btn-success" onClick={() => setAllPermissions('view', true)} disabled={!canEdit}>All View</button><button type="button" id="btnAllEdit" className="btn btn-sm btn-info" onClick={() => setAllPermissions('edit', true)} disabled={!canEdit}>All Edit</button><button type="button" id="btnAllDelete" className="btn btn-sm btn-danger" onClick={() => setAllPermissions('delete', true)} disabled={!canEdit}>All Delete</button><button type="button" id="btnClear" className="btn btn-sm btn-light" onClick={() => setAllPermissions('view', false)} disabled={!canEdit}>Clear</button></div></div>
                  <div className="px-3 py-2 border-bottom d-flex align-items-center gap-2 flex-wrap">
                    <div className="input-group input-group-sm flex-grow-1" style={{ width: 220 }}>
                      <span className="input-group-text bg-transparent" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7"/><path d="m16 16 5 5"/></svg></span>
                      <input type="search" className="form-control" placeholder="Search page name..." aria-label="Search page permissions" value={pagePermissionSearch} onChange={event => setPagePermissionSearch(event.target.value)} />
                    </div>
                    {pagePermissionSearch.trim() && <span className="small text-muted text-nowrap" aria-live="polite">{filteredMenus.length} of {menus.length} pages</span>}
                  </div>
                  <div className="card-body p-0"><div className="table-responsive" style={{ maxHeight: 'min(54vh, 520px)', overflowY: 'auto' }}><table className="table table-sm table-hover align-middle mb-0"><thead className="table-light" style={{ position: 'sticky', top: 0, zIndex: 1 }}><tr><th>Page</th>{[['view', 'View'], ['edit', 'Edit'], ['delete', 'Delete']].map(([key, label]) => <th key={key} className="text-center"><div className="form-check d-inline-flex gap-2 align-items-center mb-0"><input type="checkbox" id={`chk${label}All`} className="form-check-input" aria-label={`${label} all pages`} checked={menus.length > 0 && menus.every(row => permissions[text(row.M_ID)]?.[key])} onChange={event => setAllPermissions(key, event.target.checked)} disabled={!canEdit} /><label htmlFor={`chk${label}All`} className="mb-0 text-nowrap">{label} <span className="text-muted fw-normal">({permissionCounts[key]})</span></label></div></th>)}</tr></thead>
                    <tbody>{filteredMenus.length === 0 && <tr><td colSpan="4" className="text-center text-muted py-3">No matching pages found.</td></tr>}{filteredMenus.map((row, index) => { const id = text(row.M_ID); const state = permissions[id] || {}; return <tr key={id || index}><td><span className="fw-medium">{text(row.M_NAME)}</span><input type="hidden" name="MENU_ID" value={id} /></td>{['view', 'edit', 'delete'].map(key => <td key={key} className="text-center"><input type="checkbox" className={`form-check-input chk${key[0].toUpperCase()}${key.slice(1)}`} id={`${key}_${id}`} name={`${key.toUpperCase()}_${id}`} checked={Boolean(state[key])} onChange={event => updatePermission(id, key, event.target.checked)} disabled={!canEdit || id === dashboardMenuId && key === 'view'} /></td>)}</tr>; })}</tbody>
                  </table></div></div>
                </div></div>
              </div>}
            </div>
            <div className="modal-footer border-top flex-shrink-0"><button type="button" className="btn btn-light" onClick={() => closeUserModal()} disabled={saving}>Cancel</button><button type="submit" id="btnSubmit" className="btn btn-primary" disabled={!canEdit || pageLoading || saving}>{saving ? <><span className="spinner-border spinner-border-sm me-2" role="status" />Saving…</> : heading}</button></div>
          </form>
        </div>
      </div>
    </div>}
  </div></div>;

}
