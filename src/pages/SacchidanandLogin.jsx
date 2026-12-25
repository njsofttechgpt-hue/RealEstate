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
  const [errorKey, setErrorKey] = useState(0);
  useEffect(() => { document.title = 'Sacchidanand | Admin Login'; }, []);

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    if (!username.trim() || !password) { setError('Enter your username and password.'); setErrorKey(k => k + 1); return; }
    setBusy(true); setError('');
    try { const profile = await appLogin(username.trim(), password); setPassword(''); onSuccess(profile); }
    catch (err) { setError(err.message || 'Unable to sign in.'); setErrorKey(k => k + 1); }
    finally { setBusy(false); }
  }

  return (
    <div className="sl-root">
      <section className="sl-visual" aria-hidden="true">
        <div className="sl-visual-inner">
          <div className="sl-logo-pill">
            <img src="/sacchidanand/logo.png" alt="" />
          </div>
          <h2 className="sl-visual-title">Plots and projects, <span>managed in one place.</span></h2>
          <p className="sl-visual-text">Customer records, plot details and documents for Jai Sacchidanand Realities.</p>
          <ul className="sl-points">
            <li><i className="ri-map-pin-2-line" />Plots and projects</li>
            <li><i className="ri-file-list-3-line" />Documents and agreements</li>
            <li><i className="ri-shield-check-line" />Secure sign-in</li>
          </ul>
        </div>
      </section>

      <main className="sl-panel">
        <div className="sl-card">
          <img className="sl-logo" src="/sacchidanand/logo.png" alt="Jai Sacchidanand Realities" />
          <h1 className="sl-heading">Admin Login</h1>
          <p className="sl-sub">Sign in to your Sacchidanand account</p>

          {error && <div key={errorKey} className="sl-alert" role="alert">{error}</div>}

          <form onSubmit={submit} autoComplete="on" className="sl-form">
            <div className="sl-field">
              <input
                id="username" name="username" type="text" className="sl-input"
                autoComplete="username" value={username} maxLength={20} placeholder=" "
                onChange={e => setUsername(e.target.value)} disabled={busy} required
              />
              <label htmlFor="username">Username</label>
            </div>

            <div className="sl-field">
              <input
                id="mpwd" name="mpwd" type={visible ? 'text' : 'password'} className="sl-input sl-input-pass"
                autoComplete="current-password" value={password} placeholder=" "
                onChange={e => setPassword(e.target.value)} disabled={busy} required
              />
              <label htmlFor="mpwd">Password</label>
              <button
                type="button" className="sl-eye"
                aria-label={visible ? 'Hide password' : 'Show password'}
                onClick={() => setVisible(v => !v)} tabIndex={-1}
              >
                <i className={visible ? 'ri-eye-off-line' : 'ri-eye-line'} />
              </button>
            </div>

            <button type="submit" className="sl-submit" disabled={busy}>
              {busy ? 'Signing in…' : 'Sign In'}
            </button>
          </form>

          <p className="sl-foot">Jai Sacchidanand Realities</p>
        </div>
      </main>
    </div>
  );
}