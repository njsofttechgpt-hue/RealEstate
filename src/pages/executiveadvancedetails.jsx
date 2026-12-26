import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useToastState } from '../utils/toastState.js';
import SearchableSelect from '../components/SearchableSelect.jsx';
import ExecutiveReportTable from '../components/ExecutiveReportTable.jsx';
import {
  ReportDateField,
  displayReportDate,
  reportDateToIso,
  todayReportIso
} from '../components/ReportDateField.jsx';
import { getPagePermission } from '../services/pagePermission.js';
import {
  getExecutiveDetails,
  getExecutiveAdvanceReport
} from '../services/sacchidanandApi.js';
import { toExecutiveOptions } from '../utils/executiveOptions.js';
import PageHeading from '../components/PageHeading.jsx';

export const menuId = 62;

const text = value => value == null ? '' : String(value);
const companyNameValue = value => {
  const name = text(value).trim();
  return /^all(?:\s+compan(?:y|ies))?$/i.test(name) ? '' : name;
};

const norm = row =>
  Object.fromEntries(
    Object.entries(row || {}).map(([key, value]) => [
      key.toUpperCase(),
      value
    ])
  );

const amount = value => {
  const number = Number(text(value).replace(/[₹,\s]/g, ''));
  return Number.isFinite(number) ? number : 0;
};

const columns = [
  { key: 'SRNOXT', label: 'Sr/No' },
  { key: 'ADV_DATE', label: 'Advance Date', format: 'date' },
  { key: 'USERNAME', label: 'Username' },
  { key: 'MEMB_NAME', label: 'Name' },
  { key: 'MOBILE_NO', label: 'Mobile No' },
  { key: 'TRANS_TYPE', label: 'Type' },
  { key: 'REMARK', label: 'Remark' },
  { key: 'DR', label: 'Advance', format: 'money' }
];

export default function ExecutiveadvancedetailsPage({
  companySelection,
  menuList = []
}) {
  const cp = text(companySelection?.selected?.code);
  const projectName = text(import.meta.env.VITE_PROJECT_NAME).trim();
  const permission = getPagePermission(menuList, menuId);
  const pageTitle = permission.name || 'Executive Advance Details';

  const [executives, setExecutives] = useState([]);
  const [memberCode, setMemberCode] = useState('0');

  const [fdate, setFdate] = useState(todayReportIso);
  const [tdate, setTdate] = useState(todayReportIso);

  const [report, setReport] = useState(null);

  const [loadingList, setLoadingList] = useState(false);
  const [loading, setLoading] = useState(false);

  const [error, setError] = useToastState('', 'error');
  const [listError, setListError] = useToastState('', 'error');

  const requestId = useRef(0);

  // ==========================================
  // LOAD EXECUTIVE LIST
  // Same API as Sale Agent Commission
  // ==========================================

  useEffect(() => {
    setExecutives([]);
    setMemberCode('0');
    setListError('');

    if (!cp || !permission.canView) {
      setLoadingList(false);
      return;
    }

    const controller = new AbortController();

    setLoadingList(true);

    getExecutiveDetails(cp, controller.signal)
      .then(raw => {
        if (controller.signal.aborted) return;

        const data = raw?.data ?? raw;

        const list = Array.isArray(data)
          ? data
          : data?.executives ?? data?.Executives ?? data?.tables?.[0] ?? data?.Tables?.[0];

        if (!Array.isArray(list)) {
          throw new Error('Executive list response is invalid.');
        }

        setExecutives(list);
      })
      .catch(reason => {
        if (!controller.signal.aborted) {
          setListError(
            reason.message || 'Unable to load executive list.'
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

  // ==========================================
  // EXECUTIVE DROPDOWN OPTIONS
  // ==========================================

  const options = useMemo(
    () => toExecutiveOptions(executives, 'All Executive'),
    [executives]
  );

  // ==========================================
  // LOAD EXECUTIVE ADVANCE REPORT
  // ==========================================

  async function load(event, selectedMember = memberCode) {
    event?.preventDefault();

    if (!cp || !permission.canView) return;

    const from = reportDateToIso(fdate);
    const to = reportDateToIso(tdate);

    if (!from || !to || from > to) {
      setError(
        'Enter valid From and To dates. To Date must be on or after From Date.'
      );
      return;
    }

    const currentRequest = ++requestId.current;

    setLoading(true);
    setError('');
    setReport(null);

    try {
      const raw = await getExecutiveAdvanceReport(
        cp,
        from,
        to,
        selectedMember || '0'
      );

      if (currentRequest !== requestId.current) return;

      if (raw?.success === false) {
        throw new Error(raw.message || 'Unable to load report.');
      }

      const data = raw?.data ?? raw;

      const resultRows = Array.isArray(data)
        ? data
        : data?.rows ?? data?.details;

      if (!Array.isArray(resultRows)) {
        throw new Error(
          'Executive advance report data was not returned.'
        );
      }

      if (
        resultRows.some(row =>
          !row ||
          typeof row !== 'object' ||
          Array.isArray(row) ||
          Object.values(row).some(value => Array.isArray(value))
        )
      ) {
        throw new Error(
          'Executive advance report API returned invalid or nested arrays.'
        );
      }

      const rows = resultRows.map(norm);

      if (
        rows.some(row =>
          !Object.prototype.hasOwnProperty.call(row, 'DR')
        )
      ) {
        throw new Error(
          'Advance amount column DR is missing in the API response.'
        );
      }

      const rawCompanyDetails = data?.companyDetails ?? data?.CompanyDetails ?? data?.COMPANYDETAILS;
      const companyDetails = norm(
        Array.isArray(rawCompanyDetails) ? rawCompanyDetails[0] : rawCompanyDetails
      );
      const responseCompanyName = companyNameValue(companyDetails.FULL_NAME)
        || companyNameValue(data?.companyName)
        || companyNameValue(data?.CompanyName)
        || projectName
        || text(companyDetails.FULL_NAME || data?.companyName || data?.CompanyName);
      const responseCompanyAddress = text(
        companyDetails.ADDRESS ||
        data?.companyAddress ||
        data?.CompanyAddress ||
        data?.ADDRESS
      );

      setReport({
        rows,
        from,
        to,
        memberCode: selectedMember,
        companyName: cp === '0'
          ? responseCompanyName
          : text(companySelection?.selected?.FULL_NAME || companySelection?.selected?.fullName || data?.companyName || data?.CompanyName || companyDetails.FULL_NAME),
        companyAddress: cp === '0'
          ? responseCompanyAddress
          : text(companySelection?.selected?.Address || companySelection?.selected?.address || data?.companyAddress || data?.CompanyAddress || companyDetails.ADDRESS)
      });

    } catch (reason) {
      if (currentRequest !== requestId.current) return;

      setError(
        reason.message || 'Unable to load Executive Advance Details.'
      );

      setReport(null);

    } finally {
      if (currentRequest === requestId.current) {
        setLoading(false);
      }
    }
  }

  // ==========================================
  // AUTO LOAD REPORT ON COMPANY CHANGE
  // ==========================================

  useEffect(() => {
    setReport(null);
    setError('');
    setLoading(false);

    if (cp && permission.canView) {
      load(undefined, '0');
    }

    return () => {
      requestId.current++;
    };

  }, [cp, permission.canView]);

  // ==========================================
  // REPORT ROWS AND TOTAL ADVANCE
  // ==========================================

  const rows = useMemo(
    () => report?.rows || [],
    [report]
  );

  const totals = useMemo(() => ({
    DR: rows.reduce(
      (sum, row) => sum + amount(row.DR),
      0
    )
  }), [rows]);

  // ==========================================
  // COMPANY NAME AND ADDRESS
  // ==========================================

  const selectedCompany = companySelection?.selected;

  const companyName = cp === '0'
    ? companyNameValue(report?.companyName) || projectName || 'All Companies'
    : text(
      selectedCompany?.FULL_NAME ||
      selectedCompany?.fullName ||
      report?.companyName ||
      selectedCompany?.name ||
      selectedCompany?.label
    );

  const companyAddress = cp === '0'
    ? text(report?.companyAddress || selectedCompany?.Address || selectedCompany?.address || selectedCompany?.ADDRESS)
    : text(
      selectedCompany?.Address ||
      selectedCompany?.address ||
      report?.companyAddress ||
      selectedCompany?.ADDRESS ||
      ''
    );

  const subtitle = report
    ? `Advance Report from ${displayReportDate(report.from)} to ${displayReportDate(report.to)}`
    : '';

  // ==========================================
  // PAGE PERMISSION
  // ==========================================

  if (!cp || !permission.canView) {
    return (
      <div className="page-content">
        <div className="alert alert-warning">
          {!cp
            ? 'Select a company to view Executive Advance Details.'
            : 'You do not have permission to view Executive Advance Details.'}
        </div>
      </div>
    );
  }

  return (
    <div className="page-content">
      <div className="container-fluid">

        <PageHeading title={pageTitle} subtitle="Review executive advance reports and balances." />

        {/* =====================================
            REPORT SEARCH FILTER
        ===================================== */}

        <section className="card">

          <form className="card-body" onSubmit={load}>

            <div className="row g-2 align-items-end">

              {/* Executive */}

              <div className="col-lg-4">

                <SearchableSelect
                  id="executive-advance-member"
                  label="Executive"
                  options={options}
                  value={memberCode}
                  onChange={setMemberCode}
                  disabled={loadingList || loading}
                />

                {loadingList && (
                  <small className="text-muted">
                    <span className="spinner-border spinner-border-sm me-1" />
                    Loading executives...
                  </small>
                )}

              </div>

              {/* From Date */}

              <div className="col-6 col-lg-2">

                <ReportDateField
                  label="From Date"
                  value={fdate}
                  onChange={setFdate}
                />

              </div>

              {/* To Date */}

              <div className="col-6 col-lg-2">

                <ReportDateField
                  label="To Date"
                  value={tdate}
                  onChange={setTdate}
                />

              </div>

              {/* Search Button */}

              <div className="col-lg-3">

                <button
                  className="btn btn-primary btn-sm w-100"
                  type="submit"
                  disabled={loading}
                >

                  {loading ? (
                    <span className="spinner-border spinner-border-sm me-2" />
                  ) : (
                    <i className="ri-search-line me-1" />
                  )}

                  {loading ? 'Loading...' : 'Search'}

                </button>

              </div>

            </div>

          </form>

        </section>

        {/* Executive List Error */}

        {listError && (
          <div className="alert alert-danger py-2">
            <i className="ri-error-warning-line me-2" />
            {listError}
          </div>
        )}

        {/* Report Error */}

        {error && (
          <div className="alert alert-danger py-2">
            <i className="ri-error-warning-line me-2" />
            {error}
          </div>
        )}

        {/* Loading Indicator */}

        {loading && (
          <div className="card">

            <div className="card-body text-center py-5">

              <div
                className="spinner-border text-primary"
                role="status"
              />

              <div className="mt-3 text-muted">
                Loading Executive Advance Details...
              </div>

            </div>

          </div>
        )}

        {/* Executive Advance Report */}

        {!loading && report && (

          <ExecutiveReportTable
            title="Executive Advance Details"
            company={companyName}
            address={companyAddress}
            subtitle={subtitle}
            columns={columns}
            rows={rows}
            loading={loading}
            totals={totals}
            printOrientation="landscape"
          />

        )}

      </div>
    </div>
  );
}