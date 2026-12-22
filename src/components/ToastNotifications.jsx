import React from 'react';
import toast, { Toaster } from 'react-hot-toast';
import { useLayoutEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import './toast-notifications.css';

const DURATIONS = { success: 30000, warning: 35000, error: 45000 };

function ToastCard({ message, type, toastId }) {
  const duration = DURATIONS[type];
  const urgent = type === 'error' || type === 'warning';
  return <div className={`app-toast app-toast-${type}`} role={urgent ? 'alert' : 'status'} aria-live={urgent ? 'assertive' : 'polite'}>
    <span className="app-toast-icon" aria-hidden="true">{urgent ? '!' : '✓'}</span>
    <span className="app-toast-message">{message}</span>
    <button className="app-toast-dismiss" type="button" onClick={() => toast.remove(toastId)} aria-label="Dismiss notification">
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8m0-8-8 8" /></svg>
    </button>
    <span className="app-toast-progress"><span style={{ animationDuration: `${duration}ms` }} /></span>
  </div>;
}

export function showToast(type, message) {
  const text = message == null ? '' : String(message).trim();
  if (!text) return;
  const duration = DURATIONS[type];
  toast.custom(toastItem => <ToastCard message={text} type={type} toastId={toastItem.id} />, {
    duration,
    position: 'top-center'
  });
}

export function ToastNotifications() {
  const { pathname } = useLocation();
  const previousPath = useRef(pathname);
  useLayoutEffect(() => {
    if (previousPath.current !== pathname) {
      toast.remove();
      previousPath.current = pathname;
    }
  }, [pathname]);
  return <Toaster position="top-center" gutter={8} containerStyle={{ top: 16, zIndex: 11000 }} />;
}
