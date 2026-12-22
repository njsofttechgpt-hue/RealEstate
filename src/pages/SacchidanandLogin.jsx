import { useEffect, useState } from 'react';
import { useToastState } from '../utils/toastState.js';
import { appLogin } from '../services/sacchidanandApi.js';
import './sacchidanand-login.css';

export default function SacchidanandLogin({ onSuccess }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useToastState('', 'error');
  useEffect(() => { document.title = 'Sacchidanand | Admin Login'; }, []);
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    if (!username.trim() || !password) { setError('Enter your username and password.'); return; }
    setBusy(true); setError('');
    try { const profile = await appLogin(username.trim(), password); setPassword(''); onSuccess(profile); }
    catch (e) { setError(e.message || 'Unable to sign in.'); }
    finally { setBusy(false); }
  }
  return <div className="auth-page-wrapper sacchi-login d-flex align-items-center justify-content-center p-3">
    <div className="container"><div className="row justify-content-center"><div className="col-12 col-sm-10 col-md-8 col-lg-5 col-xl-4">
      <div className="text-center mb-4"><img src="/sacchidanand/logo.png" className="sacchi-login-logo" alt="Jai Sacchidanand Realities" /></div>
      <div className="card shadow-lg border-0"><div className="card-body p-4 p-md-5">
        <div className="text-center mb-4"><h4 className="fw-semibold mb-1">Admin Login</h4><p className="text-muted mb-0">Sign in to your Sacchidanand account</p></div>
        {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}
        <form onSubmit={submit} autoComplete="on">
          <div className="mb-3"><label className="form-label" htmlFor="username">Username</label><input id="username" name="username" type="text" className="form-control" autoComplete="username" value={username} onChange={e => setUsername(e.target.value)} maxLength={20} placeholder="Enter username" disabled={busy} required /></div>
          <div className="mb-3"><label className="form-label" htmlFor="mpwd">Password</label><div className="position-relative auth-pass-inputgroup"><input id="mpwd" name="mpwd" type={visible ? 'text' : 'password'} className="form-control pe-5" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter password" disabled={busy} required /><button className="btn btn-link position-absolute end-0 top-0 text-decoration-none text-muted" type="button" aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(v => !v)}><i className={visible ? 'ri-eye-off-line' : 'ri-eye-line'} /></button></div></div>
          <button type="submit" className="btn btn-primary w-100 mt-2" disabled={busy}>{busy ? <><span className="spinner-border spinner-border-sm me-2" role="status" />Signing in…</> : 'Sign In'}</button>
        </form>
      </div></div><p className="text-center text-muted fs-12 mt-4">Jai Sacchidanand Realities</p>
    </div></div></div>
  </div>;
}
