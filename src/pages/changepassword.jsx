
import React, { useState } from 'react';
import { useToastState } from '../utils/toastState.js';
import { changePassword } from '../services/sacchidanandApi.js';
import { confirmAction, showLoadingAlert } from '../utils/confirmation.js';

export const menuId = 23;

const styles = `
.change-password-page {
  padding-bottom: 12px;
}

.change-password-page .password-wrapper {
  max-width: 510px;
  margin: 0 auto;
}

.change-password-page .password-card {
  background: var(--vz-card-bg, #fff);
  border: 1px solid var(--bs-border-color, #e8eaf1);
  border-radius: 12px;
  overflow: hidden;
  box-shadow: 0 4px 18px rgba(30,45,80,.06);
}

.change-password-page .password-header {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 15px 20px;
  background: linear-gradient(115deg, #f0f3ff, #f9faff);
  border-bottom: 1px solid #e8ecf5;
}

.change-password-page .header-icon {
  width: 42px;
  height: 42px;
  min-width: 42px;
  border-radius: 10px;
  background: linear-gradient(135deg, #5368ad, #344985);
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-size: 21px;
}

.change-password-page .header-title {
  font-size: 16px;
  font-weight: 600;
  color: #303b52;
  margin: 0 0 3px;
}

.change-password-page .header-subtitle {
  font-size: 11px;
  color: #7a8498;
  margin: 0;
}

.change-password-page .password-body {
  padding: 18px 20px;
}

.change-password-page .field-group {
  margin-bottom: 13px;
}

.change-password-page .form-label {
  display: block;
  font-size: 12px;
  font-weight: 600;
  color: var(--vz-body-color, #344054);
  margin-bottom: 6px;
}

.change-password-page .input-wrapper {
  position: relative;
}

.change-password-page .input-wrapper .form-control {
  height: 39px;
  border: 1px solid #dfe3ec;
  border-radius: 7px;
  padding: 0 40px 0 38px;
  font-size: 12px;
  background: var(--vz-input-bg, #fff);
  color: var(--vz-body-color, #344054);
  transition: border-color .2s, box-shadow .2s;
}

.change-password-page .input-wrapper .form-control:focus {
  border-color: #6278ba;
  box-shadow: 0 0 0 3px rgba(83,104,173,.1);
}

.change-password-page .field-icon {
  position: absolute;
  left: 12px;
  top: 50%;
  transform: translateY(-50%);
  font-size: 16px;
  color: #98a2b3;
  pointer-events: none;
}

.change-password-page .toggle-password {
  position: absolute;
  right: 10px;
  top: 50%;
  transform: translateY(-50%);
  background: transparent;
  border: 0;
  color: #8a94a6;
  font-size: 17px;
  cursor: pointer;
  padding: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.change-password-page .toggle-password:hover {
  color: #5368ad;
}

.change-password-page .toggle-password:focus-visible {
  outline: 2px solid #5368ad;
  border-radius: 4px;
}

.change-password-page .strength-section {
  margin-top: 7px;
}

.change-password-page .strength-bars {
  display: flex;
  gap: 5px;
  margin-bottom: 4px;
}

.change-password-page .strength-bar {
  flex: 1;
  height: 4px;
  background: #e9edf4;
  border-radius: 4px;
  transition: background .2s;
}

.change-password-page .strength-text,
.change-password-page .match-text {
  font-size: 11px;
}

.change-password-page .match-text {
  margin-top: 6px;
}

.change-password-page .security-note {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  background: #f5f7fc;
  border: 1px solid #e8edf7;
  padding: 10px 12px;
  border-radius: 8px;
  margin-top: 2px;
}

.change-password-page .security-note i {
  font-size: 17px;
  color: #5368ad;
}

.change-password-page .security-note p {
  font-size: 11px;
  line-height: 1.5;
  color: #748095;
  margin: 0;
}

.change-password-page .password-footer {
  display: flex;
  justify-content: flex-end;
  margin-top: 15px;
  padding-top: 14px;
  border-top: 1px solid #edf0f5;
}

.change-password-page .update-btn {
  min-width: 165px;
  height: 37px;
  border: none;
  border-radius: 7px;
  background: linear-gradient(135deg, #5368ad, #394e8b);
  color: #fff;
  font-size: 12px;
  font-weight: 600;
  transition: all .2s;
}

.change-password-page .update-btn:hover:not(:disabled) {
  background: linear-gradient(135deg, #465b9c, #2f417a);
  box-shadow: 0 4px 12px rgba(70,88,150,.2);
}

.change-password-page .update-btn:disabled {
  opacity: .65;
  cursor: not-allowed;
}

.change-password-page .status-alert {
  border-radius: 7px;
  font-size: 12px;
  padding: 9px 12px;
  margin-bottom: 14px;
}

[data-bs-theme="dark"] .change-password-page .password-header {
  background: linear-gradient(115deg, #252d43, #20283a);
  border-color: #343d51;
}

[data-bs-theme="dark"] .change-password-page .header-title {
  color: #e9edf5;
}

[data-bs-theme="dark"] .change-password-page .security-note {
  background: #252d40;
  border-color: #343d51;
}

[data-bs-theme="dark"] .change-password-page .input-wrapper .form-control {
  border-color: #40495d;
}

[data-bs-theme="dark"] .change-password-page .password-footer {
  border-color: #343d51;
}

@media (max-width: 576px) {
  .change-password-page .password-wrapper {
    max-width: 100%;
  }

  .change-password-page .password-header {
    padding: 13px 15px;
  }

  .change-password-page .password-body {
    padding: 15px;
  }

  .change-password-page .field-group {
    margin-bottom: 11px;
  }

  .change-password-page .password-footer .update-btn {
    width: 100%;
  }
}
`;

export default function ChangepasswordPage() {
  const [values, setValues] = useState({
    oldPassword: '',
    newPassword: '',
    confirmPassword: ''
  });

  const [busy, setBusy] = useState(false);
  const [error, setError] = useToastState('', 'error');
  const [notice, setNotice] = useToastState('', 'success');

  const [showPasswords, setShowPasswords] = useState({
    oldPassword: false,
    newPassword: false,
    confirmPassword: false
  });

  const update = event => {
    setValues(current => ({
      ...current,
      [event.target.name]: event.target.value
    }));
  };

  const toggleVisibility = field => {
    setShowPasswords(current => ({
      ...current,
      [field]: !current[field]
    }));
  };

  const getStrength = password => {
    if (!password) return 0;

    let score = 0;

    if (password.length >= 8) score++;
    if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
    if (/[0-9]/.test(password)) score++;
    if (/[^A-Za-z0-9]/.test(password)) score++;

    return Math.max(1, score);
  };

  const strength = getStrength(values.newPassword);

  const strengthLabels = [
    '',
    'Weak',
    'Fair',
    'Good',
    'Strong'
  ];

  const strengthColors = [
    '',
    '#e74c3c',
    '#f39c12',
    '#3498db',
    '#27ae60'
  ];

  const passwordsMatch =
    values.confirmPassword.length > 0 &&
    values.newPassword === values.confirmPassword;

  async function submit(event) {
    event.preventDefault();

    if (busy) return;

    if (
      !values.oldPassword ||
      !values.newPassword ||
      !values.confirmPassword
    ) {
      return setError('Complete all password fields.');
    }

    if (values.newPassword.length > 50) {
      return setError('Password cannot exceed 50 characters.');
    }

    if (values.newPassword !== values.confirmPassword) {
      return setError('New passwords do not match.');
    }

    if (values.oldPassword === values.newPassword) {
      return setError(
        'Choose a new password different from your current password.'
      );
    }

    if (!await confirmAction('Are you sure you want to update your password?')) return;

    setBusy(true);
    setError('');
    setNotice('');
    const closeLoading = showLoadingAlert('Updating password...');

    try {
      const result = await changePassword(
        values.oldPassword,
        values.newPassword,
        values.confirmPassword
      );

      setValues({
        oldPassword: '',
        newPassword: '',
        confirmPassword: ''
      });

      setNotice(
        result?.message || 'Password updated successfully.'
      );
    } catch (requestError) {
      setError(
        requestError.message || 'Unable to update password.'
      );
    } finally {
      closeLoading();
      setBusy(false);
    }
  }

  const renderPasswordField = (
    label,
    name,
    id,
    autoComplete
  ) => (
    <div className="field-group">
      <label className="form-label" htmlFor={id}>
        {label}
      </label>

      <div className="input-wrapper">
        <i className="ri-lock-2-line field-icon" />

        <input
          id={id}
          name={name}
          type={showPasswords[name] ? 'text' : 'password'}
          className="form-control"
          value={values[name]}
          onChange={update}
          autoComplete={autoComplete}
          maxLength={50}
          disabled={busy}
          placeholder={`Enter ${label.toLowerCase()}`}
        />

        <button
          type="button"
          className="toggle-password"
          onClick={() => toggleVisibility(name)}
          disabled={busy}
          aria-label={
            showPasswords[name]
              ? `Hide ${label.toLowerCase()}`
              : `Show ${label.toLowerCase()}`
          }
        >
          <i
            className={
              showPasswords[name]
                ? 'ri-eye-off-line'
                : 'ri-eye-line'
            }
          />
        </button>
      </div>

      {name === 'newPassword' && values.newPassword && (
        <div className="strength-section">
          <div className="strength-bars">
            {[1, 2, 3, 4].map(index => (
              <div
                key={index}
                className="strength-bar"
                style={{
                  background:
                    index <= strength
                      ? strengthColors[strength]
                      : undefined
                }}
              />
            ))}
          </div>

          <div className="strength-text">
            Password strength:{' '}
            <span
              style={{
                color: strengthColors[strength],
                fontWeight: 600
              }}
            >
              {strengthLabels[strength]}
            </span>
          </div>
        </div>
      )}

      {name === 'confirmPassword' &&
        values.confirmPassword && (
          <div
            className="match-text"
            style={{
              color: passwordsMatch
                ? '#27ae60'
                : '#e74c3c'
            }}
          >
            <i
              className={
                passwordsMatch
                  ? 'ri-checkbox-circle-line me-1'
                  : 'ri-error-warning-line me-1'
              }
            />
            {passwordsMatch
              ? 'Passwords match'
              : 'Passwords do not match'}
          </div>
        )}
    </div>
  );

  return (
    <div className="page-content change-password-page">
      <style>{styles}</style>

      <div className="container-fluid">
        <div className="password-wrapper">
          <div className="password-card">
            <div className="password-header">
              <div className="header-icon">
                <i className="ri-shield-keyhole-line" />
              </div>

              <div>
                <h5 className="header-title">
                  Update Your Password
                </h5>

                <p className="header-subtitle">
                  Keep your account safe and secure
                </p>
              </div>
            </div>

            <div className="password-body">
              {error && (
                <div
                  className="alert alert-danger status-alert"
                  role="alert"
                >
                  <i className="ri-error-warning-line me-2" />
                  {error}
                </div>
              )}

              

              <form onSubmit={submit} autoComplete="off">
                {renderPasswordField(
                  'Current Password',
                  'oldPassword',
                  'change-old-password',
                  'current-password'
                )}

                {renderPasswordField(
                  'New Password',
                  'newPassword',
                  'change-new-password',
                  'new-password'
                )}

                {renderPasswordField(
                  'Confirm New Password',
                  'confirmPassword',
                  'change-confirm-password',
                  'new-password'
                )}

                <div className="security-note">
                  <i className="ri-information-line" />

                  <p>
                    <strong>Password Security Tip</strong>
                    <br />
                    For better security, use at least 8 characters
                    with uppercase and lowercase letters,
                    numbers, and special characters.
                  </p>
                </div>

                <div className="password-footer">
                  <button
                    type="submit"
                    className="update-btn"
                    disabled={busy}
                  >
                    {busy ? (
                      <>
                        <i className="ri-loader-4-line ri-spin me-2" />
                        Please wait...
                      </>
                    ) : (
                      <>
                        <i className="ri-save-3-line me-2" />
                        Update Password
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
