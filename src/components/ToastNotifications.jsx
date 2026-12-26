import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import toast, { Toaster } from 'react-hot-toast';
import { useLocation } from 'react-router-dom';
import './toast-notifications.css';

const DURATIONS = { success: 30000, warning: 35000, error: 45000 };

function ToastCard({ message, type, toastId }) {
  const duration = DURATIONS[type];
  const urgent = type === 'error' || type === 'warning';
  const loading = type === 'loading';
  return <div className={`app-toast app-toast-${type}`} role={urgent ? 'alert' : 'status'} aria-live={urgent ? 'assertive' : 'polite'}>
    <span className="app-toast-icon" aria-hidden="true">{loading ? <span className="app-toast-spinner" /> : urgent ? '!' : '✓'}</span>
    <span className="app-toast-message">{message}</span>
    <button className="app-toast-dismiss" type="button" onClick={() => toast.remove(toastId)} aria-label="Dismiss notification">
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8m0-8-8 8" /></svg>
    </button>
    <span className={`app-toast-progress${loading ? ' app-toast-progress-loading' : ''}`}><span style={loading ? undefined : { animationDuration: `${duration}ms` }} /></span>
  </div>;
}

export function showToast(type, message, position = 'top-center') {
  const text = message == null ? '' : String(message).trim();
  if (!text) return;
  const duration = DURATIONS[type];
  toast.custom(toastItem => <ToastCard message={text} type={type} toastId={toastItem.id} />, {
    duration,
    position
  });
}

export function showLoadingToast(message, position = 'top-right') {
  const text = message == null ? '' : String(message).trim();
  if (!text) return () => {};
  const toastId = toast.custom(toastItem => <ToastCard message={text} type="loading" toastId={toastItem.id} />, {
    duration: Infinity,
    position
  });
  return () => toast.dismiss(toastId);
}

export function ToastNotifications() {
  const { pathname } = useLocation();
  const previousPath = useRef(pathname);
  const [dialogHost, setDialogHost] = useState(null);
  useLayoutEffect(() => {
    if (previousPath.current !== pathname) {
      toast.remove();
      previousPath.current = pathname;
    }
  }, [pathname]);
  useEffect(() => {
    const updateDialogHost = () => {
      const dialogs = document.querySelectorAll('dialog[open]');
      setDialogHost(dialogs.length ? dialogs[dialogs.length - 1] : null);
    };
    const observer = new MutationObserver(updateDialogHost);
    observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] });
    updateDialogHost();
    return () => observer.disconnect();
  }, []);
  const toaster = <Toaster position="top-center" gutter={8} containerStyle={{ top: 16, zIndex: 11000 }} />;
  return dialogHost ? createPortal(toaster, dialogHost) : toaster;
}
