import React from 'react';
import toast, { Toaster } from 'react-hot-toast';
import './toast-notifications.css';

const DURATIONS = { success: 30000, error: 45000 };

function ToastCard({ message, type, toastId }) {
  const duration = DURATIONS[type];
  return <div className={`app-toast app-toast-${type}`} role={type === 'error' ? 'alert' : 'status'} aria-live={type === 'error' ? 'assertive' : 'polite'}>
    <span className="app-toast-icon" aria-hidden="true">{type === 'error' ? '!' : '✓'}</span>
    <span className="app-toast-message">{message}</span>
    <button className="app-toast-dismiss" type="button" onClick={() => toast.dismiss(toastId)} aria-label="Dismiss notification">×</button>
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
  return <Toaster position="top-center" gutter={8} containerStyle={{ top: 16, zIndex: 11000 }} />;
}
