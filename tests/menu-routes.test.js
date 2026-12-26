import { describe, expect, test } from 'vitest';
import manifest from '../src/pages/manifest.json';
import { localRouteForMenu, menuPageBySlug, resolvePageSlug } from '../src/services/menuRoutes.js';
import { normalizeMenus } from '../src/utils/menuAccess.js';

const databasePages = [
  [3, 'collectionstatement', 'dailycollectionregister'],
  [4, 'dashboard', 'sacchidanand-dashboard'],
  [5, 'execcutecommission', 'exectivecommission'],
  [10, 'exectivepaymentdetails', 'saleagentcommission'],
  [12, 'transactionentry', 'transaction'],
  [64, 'transfertransaction', 'transfertransaction'],
  [13, 'createmember', 'createexecutive'],
  [14, 'saleorder', 'customercreation'],
  [15, 'customerdetails', 'customerdetails'],
  [16, 'aggrementexecutiveentry', 'customerentrymodify'],
  [17, 'registrationreport', 'executivedetails'],
  [18, 'addupdateplot', 'plotdetails'],
  [19, 'saleorderdetails', 'plotorderdetails'],
  [20, 'addupdateproject', 'projectdetails'],
  [21, 'tokenorderdetails', 'tokendetails'],
  [22, 'tokenorder', 'tokenorder'],
  [23, 'changepass', 'changepassword'],
  [24, 'logout', 'logout'],
  [25, 'execcutecustomerplotdetails', 'saleagentcommission2'],
  [26, 'popupimgupload', 'uploadbanner'],
  [29, 'franchisepaymentdetails', 'salefranchisecommission'],
  [30, 'franchisecustomerplotdetails', 'salefranchisecommission2'],
  [31, 'franchisecommission', 'franchisecommission'],
  [32, 'franchisecustomerdetails', 'franchisecustomerdetails'],
  [33, 'addupdatefranchise', 'franchisemaster'],
  [35, 'addupdatemenu', 'adduser'],
  [36, 'noemipaidcustomerdetails', 'emipaidunpaiddetails'],
  [37, 'agreementuploadreport', 'agreementuploaddetails'],
  [38, 'addupdategroup', 'groupdetails'],
  [39, 'createenquiry', 'createenquiry'],
  [41, 'sendnotification', 'sendnotificationsms'],
  [42, 'notificationlist', 'notificationlist'],
  [44, 'createevent', 'createevent'],
  [45, 'eventregisterdetails', 'eventuserslist'],
  [46, 'adddocument', 'uploaddocument'],
  [47, 'replacechain', 'exectivereplacechain'],
  [48, 'customerduesummary', 'customerduesummary'],
  [49, 'lastmonthduesummary', 'lastmonthdue'],
  [50, 'bookingdetails', 'bookingdetails'],
  [51, 'addupdatecompanybank', 'companybankmaster'],
  [52, 'followupreport', 'followupdetails'],
  [53, 'bookingpaymentstatus', 'bookingpaymentstatus'],
  [54, 'projectcustomerstatement', 'customerstatement'],
  [55, 'followupcustomerdetails', 'followupcustomerdetails'],
  [56, 'registrationreport/topleader', 'topleaderdetails'],
  [58, 'leaderstatement', 'leadercustomerstatement'],
  [59, 'leadercustomerplotdetails', 'leadercommissionall'],
  [60, 'leadercommission', 'allleadercommission'],
  [61, 'plottempbookdetails', 'plotholdcontrolpanel'],
  [62, 'advancereport/executive', 'executiveadvancedetails'],
  [63, 'sendsmswhatsapp', 'sendsmswhatsaap']
];

describe('database React page routing', () => {
  test.each(databasePages)('routes menu %i page name %s to %s', (id, pageName, slug) => {
    expect(resolvePageSlug(pageName)).toBe(slug);
    expect(localRouteForMenu({ id, page: pageName })).toBe(id === 4 ? '/' : id === 24 ? null : `/${slug}`);
    expect(menuPageBySlug.has(slug)).toBe(true);
    if (slug !== 'logout') expect(manifest[slug]).toBeDefined();
  });

  test('normalizes casing, surrounding slashes and .jsx suffixes', () => {
    expect(resolvePageSlug('/RegistrationReport/TopLeader.jsx/')).toBe('topleaderdetails');
  });

  test('routes Plot Area Details from its database page name', () => {
    const [item] = normalizeMenus([{ id: 70, name: 'Plot Area Details', REACT_PAGE_NAME: 'PlotAreaDetails', canView: 'Y' }]);
    expect(item.page).toBe('PlotAreaDetails');
    expect(resolvePageSlug(item.page)).toBe('plotareadetails');
    expect(localRouteForMenu(item)).toBe('/plotareadetails');
    expect(manifest.plotareadetails).toBeDefined();
  });

  test.each([
    ['executiveregisterlist', 'ExecutiveRegisterList'],
    ['customerregisterlist', 'CustomerRegisterList'],
    ['tokenreceiptreport', 'TokenReceiptReport']
  ])('routes %s registration/receipt page', (slug, pageName) => {
    expect(resolvePageSlug(pageName)).toBe(slug);
    expect(localRouteForMenu({ id: 70, page: pageName })).toBe(`/${slug}`);
    expect(manifest[slug]).toBeDefined();
  });

  test.each([
    [67, 'executiveregisterlistApp', 'executiveregisterlist'],
    [68, 'customerregisterlistApp', 'customerregisterlist'],
    [69, 'tokenreceiptreportApp', 'tokenreceiptreport']
  ])('routes API menu %i page %s to its report', (id, pageName, slug) => {
    const [item] = normalizeMenus([{ id, name: pageName, url: `/Report/${pageName.replace(/App$/, '')}`, page: pageName, canView: 'Y', canEdit: 'Y' }]);
    expect(resolvePageSlug(item.page)).toBe(slug);
    expect(localRouteForMenu(item)).toBe(`/${slug}`);
    expect(manifest[slug]).toBeDefined();
  });

  test('aggregates report permissions from App-suffixed menu pages and MVC URLs', async () => {
    const { getPagePermission } = await import('../src/services/menuRoutes.js');
    expect(getPagePermission([
      [{ page: 'executiveregisterlistApp', canView: 'Y', canEdit: 'N' }],
      [{ url: '/Report/ExecutiveRegisterList', canView: 'Y', canEdit: 'Y' }]
    ], 'executiveregisterlist')).toEqual({ canView: true, canEdit: true });
  });

  test('routes a database menu row using REACT_PAGE_NAME and its actual menu ID', () => {
    const [item] = normalizeMenus([{ id: 64, name: 'Transfer Transaction', REACT_PAGE_NAME: 'transfertransaction', canView: 'Y' }]);
    expect(item.page).toBe('transfertransaction');
    expect(localRouteForMenu(item)).toBe('/transfertransaction');
    expect(manifest.transfertransaction.sacchidanandMenuId).toBe(64);
  });
});
