import React, { useState } from 'react';
import { useToastState } from '../utils/toastState.js';
import NotificationComposer from '../components/NotificationComposer.jsx';
import { getPagePermission } from '../services/pagePermission.js';

export const menuId = 41;
const text = value => value == null ? '' : String(value);

export default function SendnotificationsmsPage({ companySelection, menuList = [] }) {
  const cpCode = text(companySelection?.selected?.code);
  const permission = getPagePermission(menuList, menuId);
  const [notice, setNotice] = useToastState('', 'success');

  return <div className="page-content"><div className="container-fluid">
    <div className="d-flex align-items-center justify-content-between gap-3 flex-wrap mb-3">
      <div><h4 className="mb-1">Send Notification / SMS</h4><p className="text-muted mb-0">Send a push notification to app users or a selected recipient.</p></div>
      <a href="/notificationlist" className="btn btn-soft-primary"><i className="ri-list-check me-1"/>Notification List</a>
    </div>
    {!cpCode && <div className="alert alert-warning">Select a company to send notifications.</div>}
    {cpCode && !permission.canView && <div className="alert alert-warning">You do not have permission to view Send Notification.</div>}
    
    {cpCode && permission.canView && <NotificationComposer cpCode={cpCode} canEdit={permission.canEdit} onSent={result => setNotice(result?.message || 'Notification sent successfully.')} />}
  </div></div>;
}
