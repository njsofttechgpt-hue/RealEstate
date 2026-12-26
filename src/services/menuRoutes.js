import menuPages from '../data/menuPages.json';

// Central temporary page registry; IDs and original URLs are references only.
// Navigation always stays in this React app. Original MVC URLs are NOT opened.
export const registeredMenuPages = menuPages;
export const menuPageById = new Map(menuPages.map(item => [Number(item.id), item]));
export const menuPageBySlug = new Map(menuPages.map(item => [item.slug, item]));

const databasePageAliases = new Map(Object.entries({
  collectionstatement: 'dailycollectionregister',
  dashboard: 'sacchidanand-dashboard',
  execcutecommission: 'exectivecommission',
  exectivepaymentdetails: 'saleagentcommission',
  transactionentry: 'transaction',
  'admin/transfertransaction': 'transfertransaction',
  createmember: 'createexecutive',
  addupdateplot: 'plotdetails',
  addupdateproject: 'projectdetails',
  addupdatemenu: 'adduser',
  aggrementexecutiveentry: 'customerentrymodify',
  registrationreport: 'executivedetails',
  saleorder: 'customercreation',
  saleorderdetails: 'plotorderdetails',
  tokenorderdetails: 'tokendetails',
  executiveregisterlist: 'executiveregisterlist',
  executiveregisterlistapp: 'executiveregisterlist',
  customerregisterlist: 'customerregisterlist',
  customerregisterlistapp: 'customerregisterlist',
  tokenreceiptreport: 'tokenreceiptreport',
  tokenreceiptreportapp: 'tokenreceiptreport',
  plotareadetails: 'plotareadetails',
  changepass: 'changepassword',
  execcutecustomerplotdetails: 'saleagentcommission2',
  popupimgupload: 'uploadbanner',
  franchisepaymentdetails: 'salefranchisecommission',
  franchisecustomerplotdetails: 'salefranchisecommission2',
  addupdatefranchise: 'franchisemaster',
  noemipaidcustomerdetails: 'emipaidunpaiddetails',
  agreementuploadreport: 'agreementuploaddetails',
  addupdategroup: 'groupdetails',
  sendnotification: 'sendnotificationsms',
  eventregisterdetails: 'eventuserslist',
  adddocument: 'uploaddocument',
  replacechain: 'exectivereplacechain',
  lastmonthduesummary: 'lastmonthdue',
  plottempbookdetails: 'plotholdcontrolpanel',
  addupdatecompanybank: 'companybankmaster',
  followupreport: 'followupdetails',
  projectcustomerstatement: 'customerstatement',
  followupcustomerdetails: 'followupcustomerdetails',
  'registrationreport/topleader': 'topleaderdetails',
  'advancereport/executive': 'executiveadvancedetails',
  leaderstatement: 'leadercustomerstatement',
  leadercustomerplotdetails: 'leadercommissionall',
  leadercommission: 'allleadercommission',
  sendsmswhatsapp: 'sendsmswhatsaap',
  logout: 'logout'
}));

export function resolvePageSlug(value) {
  const slug = String(value ?? '').trim().replace(/^\/+|\/+$/g, '').replace(/\.jsx$/i, '').toLowerCase();
  if (/^admin\/createmember\/\d+$/.test(slug)) return 'createexecutive';
  if (/^(?:admin\/projectcustomerstatement|projectcustomerstatement|customerstatement)\/\d+$/.test(slug)) return 'customerstatement';
  return databasePageAliases.get(slug) || slug;
}

export function menuLeafItems(menuList = []) {
  const children = item => Array.isArray(item?.submenuItems) ? item.submenuItems : [];
  return (Array.isArray(menuList) ? menuList : []).flatMap(item => children(item).length ? children(item) : [item]);
}

export function allowedMenuItem(menuList, id) {
  return menuLeafItems(menuList).find(item => Number(item.id) === Number(id)) || null;
}

export function getPagePermission(menuList, pageSlug) {
  let canView = false;
  let canEdit = false;
  const visit = items => {
    for (const item of items || []) {
      if (Array.isArray(item)) {
        visit(item);
        continue;
      }
      const page = resolvePageSlug(item.page ?? item.Page);
      const url = String(item.url ?? item.Url ?? '').split('?')[0].replace(/\/+$/, '');
      const urlPage = resolvePageSlug(url.split('/').pop());
      if ((page === pageSlug || urlPage === pageSlug) && String(item.canView ?? item.CanView).toUpperCase() === 'Y') {
        canView = true;
        canEdit ||= String(item.canEdit ?? item.CanEdit).toUpperCase() === 'Y';
      }
      visit(item.submenuItems ?? item.SubmenuItems);
    }
  };
  visit(menuList);
  return { canView, canEdit };
}

export function localRouteForMenu(item) {
  if (!item || (Array.isArray(item.submenuItems) && item.submenuItems.length)) return null;
  if (Number(item.id) === 24 || String(item.url).toLowerCase() === '/login/logout') return null;
  if (Number(item.id) === 4 || String(item.url).toLowerCase() === '/admin/dashboard') return '/';
  const page = menuPageById.get(Number(item.id));
  const slug = resolvePageSlug(item.page);
  if (['plotareadetails', 'executiveregisterlist', 'customerregisterlist', 'tokenreceiptreport'].includes(slug)) return `/${slug}`;
  if (['dashboard', 'index', 'sacchidanand-dashboard'].includes(slug)) return '/';
  if (menuPageBySlug.has(slug)) return `/${slug}`;
  // An API-added menu without a generated component still receives a local placeholder.
  return page ? `/${page.slug}` : item.id != null ? `/menu/${encodeURIComponent(item.id)}` : null;
}
