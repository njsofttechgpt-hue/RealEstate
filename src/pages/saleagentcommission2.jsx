import React, { useEffect, useMemo, useState } from 'react';
import { useToastState } from '../utils/toastState.js';
import SearchableSelect from '../components/SearchableSelect.jsx';
import ExecutiveReportTable from '../components/ExecutiveReportTable.jsx';
import { getPagePermission } from '../services/pagePermission.js';

import {
  getExecutiveDetails,
  getSaleAgentCommission2Details
} from '../services/sacchidanandApi.js';

import { toExecutiveOptions } from '../utils/executiveOptions.js';
import PageHeading from '../components/PageHeading.jsx';

export const menuId = 25;

const text = value => value == null ? '' : String(value);

const norm = row =>
  Object.fromEntries(
    Object.entries(row || {}).map(([key, value]) => [
      key.toUpperCase(),
      value
    ])
  );

const amount = value => {
  const n = Number(text(value).replace(/[₹,\s]/g, ''));
  return Number.isFinite(n) ? n : 0;
};

const columns = [
  { key: 'TOKEN_DATE', label: 'Token Date', format: 'date' },
  { key: 'NAME_DTL', label: 'Customer Name' },
  { key: 'PLOT_NO', label: 'P/F No.' },
  { key: 'AREA_SQ_FT', label: 'Area', format: 'money' },
  { key: 'TOTAL_COST', label: 'Cost', format: 'money' },
  { key: 'PERC', label: 'Sale Per(%)', format: 'money' },
  { key: 'PERC_AMT', label: 'Sale Amt', format: 'money' },
  { key: 'SQ_FT_RS', label: 'Sq.ft (Rs)', format: 'money' },
  { key: 'REC_AMT', label: 'Rec. Amt.', format: 'money' },
  { key: 'COMMISSION', label: 'Earn Commission', format: 'money' },
  { key: 'BALANCE', label: 'Balance', format: 'money' }
];

export default function Saleagentcommission2Page({
  companySelection,
  menuList = []
}) {
  const cp = text(companySelection?.selected?.code);
  const permission = getPagePermission(menuList, menuId);
  const pageTitle = permission.name || 'Sale Agent Commission 2';

  const [executives, setExecutives] = useState([]);
  const [memberCode, setMemberCode] = useState('0');
  const [report, setReport] = useState(null);

  const [loadingList, setLoadingList] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useToastState('', 'error');

  // Load Executive dropdown
  // Same API as Sale Agent Commission 1

  useEffect(() => {
    setExecutives([]);
    setMemberCode('0');
    setReport(null);
    setError('');
    setLoading(false);
    setLoadingList(false);

    if (!cp || !permission.canView) return;

    const controller = new AbortController();

    setLoadingList(true);

    getExecutiveDetails(cp, controller.signal)
      .then(raw => {
        if (controller.signal.aborted) return;

        const data = raw?.data ?? raw;

        const list = Array.isArray(data)
          ? data
          : data?.executives
            ?? data?.Executives
            ?? data?.tables?.[0]
            ?? data?.Tables?.[0];

        if (!Array.isArray(list)) {
          throw new Error('Invalid executive list response.');
        }

        setExecutives(list);
      })
      .catch(reason => {
        if (!controller.signal.aborted) {
          setError(
            reason.message || 'Unable to load executives.'
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadingList(false);
        }
      });

    return () => controller.abort();

  }, [cp, permission.canView]);

  // Executive dropdown options

  const options = useMemo(
    () => toExecutiveOptions(executives, 'Select Executive'),
    [executives]
  );

  // Automatically load report after executive selection

  useEffect(() => {
    setReport(null);
    setLoading(false);

    if (
      !cp ||
      !permission.canView ||
      loadingList ||
      !memberCode ||
      memberCode === '0' ||
      !options.some(option => text(option.value) === memberCode)
    ) {
      return;
    }

    const controller = new AbortController();

    setLoading(true);
    setError('');

    getSaleAgentCommission2Details(
      cp,
      memberCode,
      controller.signal
    )
      .then(raw => {
        if (controller.signal.aborted) return;

        const data = raw?.data ?? raw;

        if (!Array.isArray(data?.details)) {
          throw new Error('Invalid commission details response.');
        }

        setReport({
          rows: data.details.map(norm),

          executive:
            (data.executiveDetails || []).map(norm)[0] || {},

          company:
            (data.companyDetails || []).map(norm)[0] || {},

          address: text(data.companyAddress),
           companyName: text(data.companyName)
        });
      })
      .catch(reason => {
        if (!controller.signal.aborted) {
          setError(
            reason.message ||
            'Unable to load executive plot commission.'
          );

          setReport(null);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();

  }, [
    cp,
    memberCode,
    permission.canView,
    loadingList,
    options
  ]);

  // Report rows

  const rows = report?.rows || [];

  // Report totals

  const totals = useMemo(() => {
    return rows.reduce(
      (result, row) => ({
        REC_AMT:
          result.REC_AMT + amount(row.REC_AMT),

        COMMISSION:
          result.COMMISSION + amount(row.COMMISSION),

        BALANCE:
          result.BALANCE + amount(row.BALANCE)
      }),
      {
        REC_AMT: 0,
        COMMISSION: 0,
        BALANCE: 0
      }
    );
  }, [rows]);

  const selectedExecutive = options.find(
    option => text(option.value) === memberCode
  );

  const executiveName = text(
    report?.executive?.MEMB_NAME ||
    report?.executive?.USERDTL ||
    selectedExecutive?.label
  );

  const companyName = text(
    report?.company?.FULL_NAME ||
     report?.companyName ||
    companySelection?.selected?.name ||
    companySelection?.selected?.label
  );

  const companyAddress = text(
    report?.address ||
    report?.company?.ADDRESS
  );

  // Reset

  function resetReport() {
    setMemberCode('0');
    setReport(null);
    setError('');
    setLoading(false);
  }

  // Permission check

  if (!cp || !permission.canView) {
    return (
      <div className="page-content">
        <div className="alert alert-warning">
          {!cp
            ? 'Select a company to view Sale Agent Commission 2.'
            : 'You do not have permission to view Sale Agent Commission 2.'}
        </div>
      </div>
    );
  }

  return (
    <div className="page-content sac2-page">

      <style>{`
        .sac2-page .executive-meta {
          width: 100%;
          border-collapse: collapse;
          margin-bottom: 12px;
          font-size: 13px;
        }

        .sac2-page .executive-meta td {
          border: 1px solid var(--bs-border-color, #ddd);
          padding: 8px 10px;
          vertical-align: middle;
        }

        .sac2-page .reset-button {
          width: 36px;
          height: 36px;
          flex-shrink: 0;
        }

        .sac2-page .loading-box {
          min-height: 180px;
          display: flex;
          flex-direction: column;
          justify-content: center;
          align-items: center;
        }

        .sac2-page .table th {
          white-space: nowrap;
        }

        .sac2-page .table td {
          vertical-align: middle;
        }
      `}</style>

      <div className="container-fluid">

        <PageHeading title={pageTitle} subtitle="Review sale agent commission details and transactions." />

        {/* Executive Filter */}

        <section className="card">

          <div className="card-body">

            <div className="row g-2 align-items-end justify-content-center">

              <div className="col-md-8 col-lg-5">

                <SearchableSelect
                  id="sale-agent-plot-executive"
                  label="Executive"
                  options={options}
                  value={memberCode}
                  onChange={value => {
                    setMemberCode(text(value));
                    setReport(null);
                    setError('');
                  }}
                  disabled={loadingList}
                />

                {loadingList && (
                  <small className="text-muted">
                    Loading executives...
                  </small>
                )}

              </div>

              <div className="col-auto">

                <button
                  type="button"
                  className="btn btn-soft-primary reset-button"
                  title="Reset"
                  aria-label="Reset report"
                  onClick={resetReport}
                  disabled={loadingList}
                >
                  <i className="ri-refresh-line" />
                </button>

              </div>

            </div>

          </div>

        </section>

        {/* Error Message */}

        {error && (
          <div className="alert alert-danger py-2">
            <i className="ri-error-warning-line me-2" />
            {error}
          </div>
        )}

        {/* Empty Executive List */}

        {!loadingList && !error && executives.length === 0 && (
          <div className="alert alert-warning py-2">
            No executives were returned.
          </div>
        )}

        {/* Loading Report */}

        {loading && (
          <section className="card">
            <div className="card-body loading-box">

              <div
                className="spinner-border text-primary"
                role="status"
              />

              <div className="text-muted mt-3">
                Loading executive commission details...
              </div>

            </div>
          </section>
        )}

        {/* Commission Report */}

        {report && !loading && (

          <ExecutiveReportTable

            title="Sale Agent Commission 2"

            company={companyName}

            address={companyAddress}

            columns={columns}

            rows={rows}

            loading={loading}

            totals={totals}

            summary={

              <table className="executive-meta">

                <tbody>

                  <tr>

                    <td colSpan={4}>
                      Executive Name :{' '}
                      <strong>{executiveName}</strong>
                    </td>

                  </tr>

                  <tr>

                    <td style={{ width: '20%' }}>
                      Contact No.
                    </td>

                    <td style={{ width: '30%' }}>
                      <strong>
                        {text(report.executive.MOBILE_NO) ||
                          'Not available'}
                      </strong>
                    </td>

                    <td style={{ width: '20%' }}>
                      PAN No.
                    </td>

                    <td style={{ width: '30%' }}>
                      <strong>
                        {text(report.executive.PANNO_FORMNO) ||
                          'Not available'}
                      </strong>
                    </td>

                  </tr>

                </tbody>

              </table>

            }

          />

        )}

      </div>

    </div>
  );
}
