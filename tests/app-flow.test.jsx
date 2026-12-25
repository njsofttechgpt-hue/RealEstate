// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, act } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import App from '../src/App.jsx';
import { setJwtToken } from '../src/services/sacchidanandApi.js';
const menus = (edit='Y') => [{id:4,name:'Dashboard',url:'/Admin/Dashboard',page:'dashboard',canView:'Y'}, {id:13,name:'Create Executive',url:'/Admin/CreateMember',page:'createexecutive',canView:'Y',canEdit:edit}, {id:14,name:'Customer Creation',url:'/Admin/SaleOrder',page:'customercreation',canView:'Y',canEdit:edit}, {id:15,name:'Customer Details',url:'/Report/CustomerDetails',page:'customerdetails',canView:'Y',canEdit:edit}, {id:16,name:'Customer Entry Modify',url:'/Report/AggrementExecutiveEntry',page:'customerentrymodify',canView:'Y',canEdit:edit}, {id:19,name:'Plot Order Details',url:'/Report/SaleOrderDetails',page:'plotorderdetails',canView:'Y',canEdit:edit},  {id:17,name:'Executive Details',url:'/Admin/RegistrationReport',page:'executivedetails',canView:'Y',canEdit:edit}, {id:56,name:'Top Leader Details',url:'/Admin/RegistrationReport/TopLeader',page:'topleaderdetails',canView:'Y',canEdit:edit}, {id:18,name:'Plot Details',url:'/Admin/AddUpdatePlot',page:'plotdetails',canView:'Y',canEdit:edit}, {id:20,name:'Project Details',url:'/Admin/AddUpdateProject',page:'projectdetails',canView:'Y',canEdit:edit}, {id:51,name:'Company Bank Master',url:'/Admin/AddUpdateCompanyBank',page:'companybankmaster',canView:'Y',canEdit:edit}];
function RouteLocation(){const location=useLocation();return <output data-testid="route-location">{location.pathname}{location.search}</output>;}
let requests, fail, expire, saved, savedPlot, savedBank, bankActive, savedExecutive, savedCustomer, savedAgreementExecutive, savedSaleOrder, savedCustomerProfile;
const row={SRNO:9,SRNOXT:1,CPCODE:1,PROJECT_CODE:'24',NAME:'Existing project',TEMP_TYPE:'Current',MAUJA:'Test',KHASARA:'1',TALUKA:'Nagpur',DISTRICT:'Nagpur',PHN:'1',PLOTS_QTY:'10',BV:'4',CP_ACCOUNT_CODE:'3',BRANCH_CODE:'1',IMG:'old.png'};
const plot={SRNO:81,SRNOXT:1,TDATE:'2026-01-01',PROJECT_CODE:'24',PROJECT_NAME:'Existing project',PLOT_NO:'A-1',MEASUREMENT:'20x30',AREA_SQ_MTR:'55.74',AREA_SQ_FT:'600',EAST:'Road',WEST:'Plot 2',NORTH:'Road',SOUTH:'Plot 3',RATE:'1000',DP:'20',TENNURE:'60',TTYPE:'RL',FLAG:'Y',PLOT_STATUS:'Available'};
const customerEntry={SRNO:51,SRNOXT:1,CPCODE:1,BOOKING_DATE:'15/01/2026',NAME_DTL:'Alice Customer',CUST_CODE:33,MOBILE_NO:'9876543210',PLOT_NO:'A-1 [24]',PROJECT_CODE:'24',PROJECT_NAME:'Existing project',MEMB_CODE:8,EXECTIVE:'Senior Person',TTYPE:'Agreement'};
const customerEntries=[customerEntry,...Array.from({length:11},(_,index)=>({...customerEntry,SRNO:52+index,SRNOXT:index+2,NAME_DTL:`Customer ${index+2}`,CUST_CODE:34+index}))];
beforeEach(()=>{
 requests=[]; fail=false;expire=false;saved=false;savedPlot=null;savedBank=false;bankActive=true;savedExecutive=null;savedCustomer=null;savedAgreementExecutive=null;savedSaleOrder=null;savedCustomerProfile=null;localStorage.clear();sessionStorage.clear();setJwtToken(null);
 window.scrollTo=vi.fn();HTMLElement.prototype.scrollIntoView=vi.fn();window.confirm=vi.fn(()=>true);
 if(!HTMLDialogElement.prototype.showModal)HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};
 if(!HTMLDialogElement.prototype.close)HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');};
 window.ApexCharts=class {render(){}destroy(){}};
 vi.stubGlobal('fetch',vi.fn(async (address,options={})=>{
  const u=new URL(address,'https://idcard.njsofttech.in');requests.push({path:u.pathname,params:u.searchParams,options});
  const response=(body,status=200)=>({ok:status>=200&&status<300,status,text:async()=>JSON.stringify(body),json:async()=>body});
  if(u.pathname.endsWith('/AppLogin')) return response({success:true,token:'test-token',expiresUtc:new Date(Date.now()+60*60*1000).toISOString(),adcode:'1',uname:'tester',menuList:menus(),companyMenus:{0:menus(),1:menus(),2:menus('N')},defaultCompanyCode:'1'});
  expect(options.headers.Authorization).toBe('Bearer test-token');
  if(expire)return response({},401);
  if(u.pathname.endsWith('/getUserCompaniesDetails'))return response({responseCode:101,data:JSON.stringify([{CPCODE:0,NAME:'All',FULL_NAME:'All Companies'},{CPCODE:1,NAME:'JSR',FULL_NAME:'Jai Sacchidanand Realities'},{CPCODE:2,NAME:'SR',FULL_NAME:'Sacchidanand Realities'}])});
  if(u.pathname.endsWith('/GetTransactionPageData'))return response({success:true,data:{customers:[],executives:[],franchises:[],payByBanks:[]}});
  if(u.pathname.endsWith('/GetCustomerStatementPageData'))return response({success:true,data:{statuses:[{SRNO:'1',NAME:'Agreement'}],projects:[{PROJECT_CODE:'24',NAME:'Existing project'}]}});
  if(u.pathname.endsWith('/GetCustomerStatement'))return response({success:true,data:u.searchParams.get('srno')==='0'?{rows:[{SRNO:'42',CUST_DETAILS:'Alice Customer',PLOT_NO:'A-1',PURCHASE_CODE:'1'}],details:[],transactions:[],followUps:[]}:{rows:[],details:[{FULL_NAME:'Selected Company Full Name'}],transactions:[],followUps:[]}});
  if(u.pathname.endsWith('/SaveFollowUp'))return response({success:true,message:'Remark updated successfully'});
  if(u.pathname.endsWith('/GetCompanyDisplayDetails'))return response({success:true,data:{companyDetails:[{CPCODE:u.searchParams.get('cpCode'),NAME:'JSR',FULL_NAME:'Selected Company',Address:'Selected Company Address',LOGO:'company-logo.png'}]}});
  if(u.pathname.endsWith('/GetFranchiseList'))return response({success:true,data:{franchises:[]}});
  if(u.pathname.endsWith('/GetDashboardPageData'))return response({success:true,data:{projects:[{PROJECT_CODE:24,NAME:'Existing project'}],executives:[{MEMB_CODE:8,USERDTL:'Test Executive'}]}});
  if(u.pathname.endsWith('/GetDashboardData'))return response({success:true,data:{business:{ChartData:[{name:'Project',data:[100]}],Months:['Nov']},plots:{qtyData:[10],Type:['Available']}}});
  if(u.pathname.endsWith('/GetProjectPageData'))return response({success:true,data:{branches:[{BRANCH_CODE:1,NAME:'MAIN'}],banks:[{SRNO:3,ACCOUNT_NAME:'JSR',BANK_NAME:'SBI',BRANCH_NAME:'Nagpur'}],nextProjectCode:'25'}});
  if(u.pathname.endsWith('/GetPlotPageData'))return response({success:true,data:{projects:[{project_code:24,project_name:'Existing project'}]}});
  if(u.pathname.endsWith('/GetPlotData'))return response({success:true,data:{project:{PROJECT_CODE:24,NAME:'Existing project',PLOTS_QTY:10,MAUJA:'Test',KHASARA:'1',TALUKA:'Nagpur',DISTRICT:'Nagpur'},counts:{TOTAL_PLOTS:1,AVALIBLE:1,SOLD:0,TOKEN:0,CANCELLED:0},plots:[{...plot,...(savedPlot||{})}]}});
  if(u.pathname.endsWith('/GetPlotBySrno'))return response({success:true,data:plot});
  if(u.pathname.endsWith('/GetSoldPlotHover'))return response({success:true,found:false});
  if(u.pathname.endsWith('/SavePlot')){expect(options.body.get('CPCODE')).toBe('1');expect(options.body.get('PROJECT_CODE_VAL')).toBe('24');savedPlot={...plot,PLOT_NO:options.body.get('PLOT_NO')};return response({success:true,message:'Plot updated successfully'});}
  if(u.pathname.endsWith('/GetProjectDetails'))return fail?response({success:false,message:'Test database error'},500):response({success:true,data:[{...row,NAME:saved?'Updated project':row.NAME}]});
  if(u.pathname.endsWith('/GetProjectBySrno'))return response({success:true,data:row});
  if(u.pathname.endsWith('/SaveProject')){expect(options.body.get('CPCODE')).toBe('1');expect(options.body.get('SRNO')).toBe('9');saved=true;return response({success:true,message:'Project updated successfully'});}
  if(u.pathname.endsWith('/GetCreateExecutivePageData'))return response({success:true,data:{branches:[{BRANCH_CODE:1,NAME:'MAIN'},{BRANCH_CODE:2,NAME:'WEST BRANCH'}],sponsors:[{MEMB_CODE:7,USERDTL:'SENIOR000 - Other Person'},{MEMB_CODE:8,USERDTL:'SENIOR001 - Senior Person'}],member:u.searchParams.get('memberCode')==='8'?{MEMB_CODE:8,BRANCH_CODE:2,SPON_CODE:7,PLACEMENT:'RIGHT',MEMB_NAME:'Edited Executive',MOBILE_NO:'9876543210',PERC:'7',MPOSITION:'Manager',BANKAC:'123456',BANKNAME:'Test Bank'}:null}});
  if(u.pathname.endsWith('/GetExecutiveDownline'))return response({success:true,data:{counts:{PLEFT:4,PRIGHT:3,COMMPER:'5'},groupA:[{REG_DATE:'2026-01-01',USERNAME:'MEMBER1',MEMB_NAME:'Member One',MOBILE_NO:'1111111111',COMMPER:'2',PLEFT:'0',PRIGHT:'0'}],groupB:[]}});
   if(u.pathname.endsWith('/GetExecutiveRegistrationReport'))return response({success:true,data:[{SRNOXT:1,MEMB_CODE:8,REG_DATE:'2026-01-01',USERNAME:'SENIOR001',MEMB_NAME:'Senior Person',MOBILE_NO:'1111111111',BANKAC:'12345',SPNAME:'Sponsor One',PERC:'5'}]});
   if(u.pathname.endsWith('/GetAgreementExecutiveReport'))return response({success:true,data:customerEntries});
   if(u.pathname.endsWith('/GetCustomerEntryPageData'))return response({success:true,data:{titles:[{SRNO:1,NAME:'Mr'}],occupations:[{SRNO:2,NAME:'Other'}]}});
   if(u.pathname.endsWith('/GetCustomerEntryDetails'))return response({success:true,data:{CUST_CODE:33,TITLE_CODE:1,FIRST_NAME:'Alice',MIDDLE_NAME:'M',LAST_NAME:'Customer',MOBILE_NO:'9876543210',AGE:'35',OCCUPATION_CODE:2,STATE:'Maharashtra',CITY:'Nagpur',PINCODE:'440001',ADDRESS:'Test Address',AADHAR_NO:'123456789012',NOMINEE_NAME:'Nominee',NOMINEE_AGE:'30',NOMINEE_RELATION:'Spouse'}});
   if(u.pathname.endsWith('/SaveCustomerEntry')){savedCustomer=options.body;return response({success:true,message:'Customer updated successfully.'});}
   if(u.pathname.endsWith('/GetCustomerCreationPageData'))return response({success:true,data:{projects:[{PROJECT_CODE:'24',NAME:'Existing project',MAUJA:'Test',KHASARA:'1',TALUKA:'Nagpur',DISTRICT:'Nagpur'}],statuses:[{SRNO:'2',NAME:'Agreement'},{SRNO:'3',NAME:'Token'}],executives:[],branches:[{BRANCH_CODE:'1',NAME:'MAIN'}],titles:[{SRNO:'1',NAME:'Mr'}],occupations:[{SRNO:'2',NAME:'Other'}],customers:[{CUST_CODE:'33',CUST_DTL:'Alice Customer - 9876543210'}]}});
   if(u.pathname.endsWith('/GetCustomerCreationSaleOrder'))return response({success:true,data:{SRNO:'51',CUST_CODE:'33',BRANCH_CODE:'1',PROJECT_CODE:'24',PLOT_NO:'A-1',PLOT_SRNO:'81',PURCHASE_CODE:'2',BOOKING_DATE:'2026-03-10',AGREEMENT_DATE:'2026-03-10',EMI_START_DATE:'2026-04-10',REMARK:'Original'}});
   if(u.pathname.endsWith('/GetCustomerCreationPlots'))return response({success:true,data:[{SRNO:'81',PLOT_NO:'A-1'}]});
   if(u.pathname.endsWith('/GetCustomerCreationPlotDetails'))return response({success:true,data:{PLOT_NO:'A-1',MEASUREMENT:'20x30',AREA_SQ_MTR:'55.74',AREA_SQ_FT:'600',RATE:'1000',TOTAL_COST:'600000',BV_SHOW:'100000',DOWN_PAYMENT:'120000',BALANCE_AMOUNT:'480000',TENURE:'60',EMI_AMOUNT:'8000',EAST:'Road',WEST:'Plot 2',NORTH:'Road',SOUTH:'Plot 3'}});
   if(u.pathname.endsWith('/GetCustomerCreationCustomer'))return response({success:true,data:{CUST_CODE:'33',TITLE_CODE:'1',FIRST_NAME:'Alice',MIDDLE_NAME:'M',LAST_NAME:'Customer',MOBILE_NO:'9876543210',AGE:'35',OCCUPATION_CODE:'2',STATE:'Maharashtra',CITY:'Nagpur',PINCODE:'440001',ADDRESS:'Test Address',AADHAR_NO:'123456789012',NOMINEE_NAME:'Nominee',NOMINEE_AGE:'30',NOMINEE_RELATION:'Spouse'}});
   if(u.pathname.endsWith('/CheckCustomerCreationMobile'))return response({success:true,data:{warning:''}});
   if(u.pathname.endsWith('/SaveCustomerCreationCustomer')){savedCustomerProfile=options.body;return response({success:true,message:options.body.get('CUST_CODESRNO')?'Customer updated successfully.':'Customer added successfully.'});}
   if(u.pathname.endsWith('/SaveCustomerCreationSaleOrder')){savedSaleOrder=options.body;return response({success:true,message:'Customer entry saved successfully.'});}
   if(u.pathname.endsWith('/GetAgreementPlotDetails'))return response({success:true,data:[{PROJECT_NAME:'Existing project',PLOT_NO:'A-1',PLOT_STATUS:'Sold',AREA_SQ_FT:'600',RATE:'1000'}]});
   if(u.pathname.endsWith('/GetAgreementExecutivePageData'))return response({success:true,data:{executives:[{MEMB_CODE:8,CUST_DTL:'Senior Person'}],assignedMemberCode:'8',rows:[{SRNO:151,MEMB_CODE:8,USERNAME:'SENIOR001',MEMB_NAME:'Senior Person',TOTAL_PLOT_SALE:'1',COMMPER:'5',TAKEN:'2',TTYPE:'M'}]}});
   if(u.pathname.endsWith('/SaveAgreementExecutive')){savedAgreementExecutive=options.body;return response({success:true,message:'Executive updated successfully.'});}
   if(u.pathname.endsWith('/GetAgreementDetailsForPreview'))return response({success:true,data:{companyCode:u.searchParams.get('cpCode')==='0'?'1':u.searchParams.get('cpCode'),details:{CPCODE:u.searchParams.get('cpCode')==='0'?'1':u.searchParams.get('cpCode'),PROJECT_CODE:'1',PROJECT_NAME:'Existing project',NAME_DTL:'Alice Customer',AGE:'35',OCCUPATION:'Other',AADHAR_NO:'123456789012',MOBILE_NO:'9876543210',ADDR:'Test Address',AGREEMENT_YEAR:'2026',MAUJA:'Test',PHN:'1',TALUKA:'Nagpur',DISTRICT:'Nagpur',KHASARA:'1',PLOT_NO:'A-1',AREA_SQ_FT:'600',RATE:'1000',TOTAL_COST:'600000',DOWN_PAYMENT:'120000',BALANCE_AMOUNT:'480000',EMI_AMOUNT:'8000',TENNURE:'60',AGREEMENT_DATE:'21/12/2026',AGREEMENT_MUDAT_DATE:'21/12/2029',TODAY_DATE:'21/12/2026',EMI_START_DATE:'21/01/2027',EAST:'Road',WEST:'Plot 2',NORTH:'Road',SOUTH:'Plot 3'}}});
   if(u.pathname.endsWith('/GetPlotOrderDetailsPageData'))return response({success:true,data:{projects:[{PROJECT_CODE:24,NAME:'Existing project'}],rows:[{SRNO:51,SRNOXT:1,REG_DATE:'2026-01-15',NAME_DTL:'Alice Customer',MOBILE_NO:'9876543210',PROJECT_NAME:'Existing project',PLOT_NO:'A-1 [24]',PURCHASE_CODE:1,TTYPE:'Agreement|primary'}]}});
   if(u.pathname.endsWith('/GetRegistrationDownline'))return response({success:true,data:{counts:{PLEFT:1,PRIGHT:0,COMMPER:'5'},groupA:[{MEMB_CODE:9,REG_DATE:'2026-01-01',USERNAME:'MEMBER1',MEMB_NAME:'Member One',MOBILE_NO:'1111111111',COMMPER:'2',PLEFT:'0',PRIGHT:'0'}],groupB:[]}});
  if(u.pathname.endsWith('/LookupExecutiveMobile'))return response({success:true,data:{name:'Mobile Match'}});
  if(u.pathname.endsWith('/SaveExecutive')){expect(options.body.get('cpCode')).toBe('1');savedExecutive=Object.fromEntries([...options.body.entries()]);return response({success:true,message:savedExecutive.MEMB_CODE==='0'?'Executive added successfully':'Executive updated successfully'});}
  if(u.pathname.endsWith('/GetCompanyBanks'))return response({success:true,data:[{SRNO:7,SRNOXT:1,CPCODE:1,ACCOUNT_NAME:savedBank?'Updated account':'Existing account',ACCOUNT_NO:'123456789',IFSC:'SBIN000001',BRANCH_NAME:'Nagpur',BANK_NAME:'SBI',FLAG:bankActive?'Y':'N'}]});
  if(u.pathname.endsWith('/GetCompanyBankBySrno'))return response({success:true,data:{SRNO:7,ACCOUNT_NAME:'Existing account',ACCOUNT_NO:'123456789',IFSC:'SBIN000001',BRANCH_NAME:'Nagpur',BANK_NAME:'SBI',QR_IMG:'old-qr.png'}});
  if(u.pathname.endsWith('/SaveCompanyBank')){expect(options.body.get('cpCode')).toBe('1');expect(options.body.get('srno')).toBe('7');expect(options.body.get('accountName')).toBe('Updated account');savedBank=true;return response({success:true,message:'Bank updated successfully'});}
  if(u.pathname.endsWith('/UpdateCompanyBankStatus')){expect(options.body.get('cpCode')).toBe('1');bankActive=options.body.get('flag')==='Y';return response({success:true,message:'Bank status updated'});}
  throw new Error('Unexpected request '+u.pathname);
 }));
});
<<<<<<< HEAD
afterEach(()=>{cleanup();vi.useRealTimers();vi.unstubAllGlobals();delete window.Swal;});
async function login(path='/') {
=======
afterEach(()=>{cleanup();vi.useRealTimers();vi.unstubAllGlobals();});
async function login(path='/login') {
>>>>>>> 8906d93 (Update Sacchidanand website)
 render(<MemoryRouter initialEntries={[path]}><><App/><RouteLocation/></></MemoryRouter>);
 fireEvent.change(screen.getByLabelText('Username'),{target:{value:'tester'}});
 fireEvent.change(screen.getByLabelText('Password'),{target:{value:'test-password'}});
 fireEvent.click(screen.getByRole('button',{name:'Sign In'}));
 await screen.findByText('Sacchidanand Dashboard', {}, { timeout: 10000 });
 await waitFor(()=>expect(requests.some(r=>r.path.endsWith('/GetDashboardData'))).toBe(true));
}
async function project() {
 fireEvent.click(screen.getAllByRole('link',{name:'Project Details'})[0]);
 fireEvent.click(await screen.findByRole('button',{name:'Add Project',exact:true},{timeout:10000}));
 await screen.findByRole('button',{name:'Save Project',exact:true}, { timeout: 10000 });
 await screen.findByText('Existing project', {}, { timeout: 10000 });
}
async function company(name) {
 fireEvent.click(document.getElementById('sacchi-customizer-company'));
 const option = screen.getAllByRole('option',{name,exact:true}).find(item=>item.classList.contains('sacchi-company-option'));
 fireEvent.click(option);
 await waitFor(()=>expect(document.getElementById('sacchi-customizer-company').textContent).toContain(name));
}
test('switching to dark theme also applies the dark vertical sidebar palette',async()=>{
 localStorage.setItem('vr01-layout','vertical');
 await login();
 fireEvent.click(document.querySelector('.light-dark-mode'));
 expect(document.documentElement.getAttribute('data-bs-theme')).toBe('dark');
 expect(document.documentElement.getAttribute('data-sidebar')).toBe('dark');
 fireEvent.click(document.querySelector('.light-dark-mode'));
 expect(document.documentElement.getAttribute('data-bs-theme')).toBe('light');
 expect(document.documentElement.getAttribute('data-sidebar')).toBe('light');
});
test('page topbar visibility can be toggled and is restored from storage',async()=>{
 await login();
 const toggle=screen.getByRole('switch',{name:'Show Page Topbar'});
 expect(toggle.checked).toBe(true);
 fireEvent.click(toggle);
 expect(document.documentElement.getAttribute('data-page-topbar')).toBe('hidden');
 expect(localStorage.getItem('vr01-page-topbar')).toBe('hidden');

 cleanup();setJwtToken(null);
 render(<MemoryRouter initialEntries={['/login']}><><App/><RouteLocation/></></MemoryRouter>);
 await screen.findByText('Sacchidanand Dashboard',{}, {timeout:10000});
 const restoredToggle=screen.getByRole('switch',{name:'Show Page Topbar'});
 expect(restoredToggle.checked).toBe(false);
 expect(document.documentElement.getAttribute('data-page-topbar')).toBe('hidden');
 fireEvent.click(restoredToggle);
 expect(document.documentElement.hasAttribute('data-page-topbar')).toBe(false);
 fireEvent.click(document.getElementById('reset-layout'));
 expect(document.documentElement.hasAttribute('data-page-topbar')).toBe(false);
 expect(localStorage.getItem('vr01-page-topbar')).toBeNull();
 expect(restoredToggle.checked).toBe(true);
});
test('opening Theme Customizer syncs selected options to the active layout',async()=>{
 await login();
 const root=document.documentElement;
 root.setAttribute('data-layout','vertical');
 root.setAttribute('data-bs-theme','dark');
 root.setAttribute('data-layout-width','boxed');
 root.setAttribute('data-sidebar-size','sm');
 document.getElementById('theme-settings-offcanvas').dispatchEvent(new Event('show.bs.offcanvas',{bubbles:true}));
 expect(document.getElementById('customizer-layout01').checked).toBe(true);
 expect(document.getElementById('layout-mode-dark').checked).toBe(true);
 expect(document.getElementById('layout-width-boxed').checked).toBe(true);
 expect(document.getElementById('sidebar-size-small').checked).toBe(true);

 root.setAttribute('data-layout','horizontal');
 root.setAttribute('data-bs-theme','light');
 root.setAttribute('data-layout-width','fluid');
 document.getElementById('theme-settings-offcanvas').dispatchEvent(new Event('show.bs.offcanvas',{bubbles:true}));
 expect(document.getElementById('customizer-layout02').checked).toBe(true);
 expect(document.getElementById('layout-mode-light').checked).toBe(true);
 expect(document.getElementById('layout-width-fluid').checked).toBe(true);
 expect(document.getElementById('customizer-layout01').checked).toBe(false);
});
test('Franchise Customer Details opens for All Companies without its menu permission',async()=>{
 localStorage.setItem('sacchi-admin-profile',JSON.stringify({uname:'tester',name:'Test User',menuList:menus(),companyMenus:{0:menus()},defaultCompanyCode:'0',jwtRequired:true}));
 localStorage.setItem('sacchi-admin-token','test-token');
 localStorage.setItem('sacchi-admin-expires-at',String(Date.now()+60*60*1000));
 localStorage.setItem('sacchi-admin-last-activity',String(Date.now()));
 localStorage.setItem('SelectedCpUser','tester');localStorage.setItem('SelectedCpCode','0');
 render(<MemoryRouter initialEntries={['/franchisecustomerdetails']}><><App/><RouteLocation/></></MemoryRouter>);
 await screen.findByText('Franchise Customer Details',{}, {timeout:10000});
 expect(screen.getByTestId('route-location').textContent).toBe('/franchisecustomerdetails');
 await waitFor(()=>expect(requests.some(r=>r.path.endsWith('/GetFranchiseList')&&r.params.get('cpCode')==='0')).toBe(true));
});
test('login and company selection wire menus to Project Details; pages call only their own JWT APIs',async()=>{
 await login();expect(requests.some(r=>r.path.includes('GetProject'))).toBe(false);
 const before=requests.length;await project();
 expect(document.getElementById('pr-PROJECT_CODE').value).toBe('25');
 fireEvent.click(document.getElementById('pr-branch'));
 fireEvent.change(screen.getByLabelText('Search Branch'),{target:{value:'MAIN'}});
 fireEvent.click(screen.getByRole('option',{name:'MAIN'}));
 fireEvent.click(document.getElementById('pr-bank'));
 fireEvent.change(screen.getByLabelText('Search Select Bank'),{target:{value:'JSR'}});
 fireEvent.click(screen.getByRole('option',{name:'JSR (SBI: Nagpur)'}));
 fireEvent.click(document.getElementById('pr-status'));
 fireEvent.change(screen.getByLabelText('Search Sales / Status'),{target:{value:'Inactive'}});
 fireEvent.click(screen.getByRole('option',{name:'Inactive'}));
 expect(screen.queryByText(/Login menu data is missing/)).toBeNull();
 expect(requests.slice(before).every(r=>!r.path.includes('Dashboard'))).toBe(true);
 expect(requests.filter(r=>r.path.includes('GetProject')).every(r=>r.params.get('cpCode')==='1')).toBe(true);
 expect(requests.every(r=>r.path.includes('/ReactWebAPI/'))).toBe(true);
 expect(localStorage.getItem('sacchi-admin-token')).toBe('test-token');
 expect(sessionStorage.getItem('sacchi-admin-token')).toBeNull();
 expect(JSON.parse(localStorage.getItem('sacchi-admin-profile'))).not.toHaveProperty('token');
});
test('Project Details sorts columns and exports the filtered project rows',async()=>{
 const previousClipboard=Object.getOwnPropertyDescriptor(navigator,'clipboard');
 const writeText=vi.fn().mockResolvedValue(undefined);
 Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText}});
 try {
  await login();await project();
  fireEvent.click(document.querySelector('.project-form-dialog [aria-label="Close"]'));
  const projectNameHeader=screen.getByRole('button',{name:/Project Name/}).closest('th');
  expect(projectNameHeader.getAttribute('aria-sort')).toBe('none');
  fireEvent.click(screen.getByRole('button',{name:/Project Name/}));
  expect(projectNameHeader.getAttribute('aria-sort')).toBe('ascending');
  fireEvent.click(screen.getByRole('button',{name:/Project Name/}));
  expect(projectNameHeader.getAttribute('aria-sort')).toBe('descending');
  expect(screen.getByRole('button',{name:'Excel'})).toBeTruthy();
  expect(screen.getByRole('button',{name:'Export CSV'})).toBeTruthy();
  expect(screen.getByRole('button',{name:'Print'})).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'Copy'}));
  await waitFor(()=>expect(writeText).toHaveBeenCalledTimes(1));
  expect(writeText.mock.calls[0][0]).toContain('Project Details');
  expect(writeText.mock.calls[0][0]).toContain('Existing project');
  expect(await screen.findByText('Project details copied successfully.',{exact:true})).toBeTruthy();
 } finally {
  if(previousClipboard) Object.defineProperty(navigator,'clipboard',previousClipboard);
  else delete navigator.clipboard;
 }
});
test('restores a valid session after refresh and discards a session inactive for an hour',async()=>{
 await login();
 cleanup();setJwtToken(null);
 render(<MemoryRouter initialEntries={['/login']}><><App/><RouteLocation/></></MemoryRouter>);
 await screen.findByText('Sacchidanand Dashboard',{}, {timeout:10000});
 expect(screen.queryByLabelText('Username')).toBeNull();
 expect(requests.some(r=>r.path.endsWith('/AppLogin'))).toBe(true);

 cleanup();setJwtToken(null);
 localStorage.setItem('sacchi-admin-last-activity',String(Date.now()-60*60*1000));
 render(<MemoryRouter initialEntries={['/login']}><><App/><RouteLocation/></></MemoryRouter>);
 await screen.findByLabelText('Username');
 expect(localStorage.getItem('sacchi-admin-profile')).toBeNull();
 expect(localStorage.getItem('sacchi-admin-token')).toBeNull();

 localStorage.setItem('sacchi-admin-profile',JSON.stringify({uname:'tester'}));
 localStorage.setItem('sacchi-admin-token','expired-token');
 localStorage.setItem('sacchi-admin-expires-at',String(Date.now()-1));
 localStorage.setItem('sacchi-admin-last-activity',String(Date.now()));
 cleanup();setJwtToken(null);
 render(<MemoryRouter initialEntries={['/login']}><><App/><RouteLocation/></></MemoryRouter>);
 await screen.findByLabelText('Username');
 expect(localStorage.getItem('sacchi-admin-token')).toBeNull();
});
test('application activity resets the inactivity timer and automatic timeout clears auth',async()=>{
 vi.useFakeTimers();
 const now=Date.now();
 localStorage.setItem('sacchi-admin-profile',JSON.stringify({uname:'tester',name:'Test User',menuList:[],jwtRequired:true}));
 localStorage.setItem('sacchi-admin-token','test-token');
 localStorage.setItem('sacchi-admin-expires-at',String(now+2*60*60*1000));
 localStorage.setItem('sacchi-admin-last-activity',String(now));
 render(<MemoryRouter initialEntries={['/login']}><App/></MemoryRouter>);
 await act(async()=>{await Promise.resolve();});
 await act(async()=>{await vi.advanceTimersByTimeAsync(59*60*1000);});
 localStorage.setItem('sacchi-admin-last-activity',String(Date.now()));
 fireEvent(window,new StorageEvent('storage',{key:'sacchi-admin-last-activity',newValue:localStorage.getItem('sacchi-admin-last-activity')}));
 expect(Number(localStorage.getItem('sacchi-admin-last-activity'))).toBe(Date.now());
 await act(async()=>{await vi.advanceTimersByTimeAsync(59*60*1000);});
 expect(localStorage.getItem('sacchi-admin-token')).toBe('test-token');
 await act(async()=>{await vi.advanceTimersByTimeAsync(60*1000);});
 expect(localStorage.getItem('sacchi-admin-profile')).toBeNull();
 expect(localStorage.getItem('sacchi-admin-token')).toBeNull();
});
test('login returns to the requested page and logout is shared across tabs',async()=>{
 render(<MemoryRouter initialEntries={['/customercreation']}><><App/><RouteLocation/></></MemoryRouter>);
 fireEvent.change(screen.getByLabelText('Username'),{target:{value:'tester'}});
 fireEvent.change(screen.getByLabelText('Password'),{target:{value:'test-password'}});
 fireEvent.click(screen.getByRole('button',{name:'Sign In'}));
 await screen.findByText('Create a customer booking or agreement');
 expect(screen.getByTestId('route-location').textContent).toBe('/customercreation');
 localStorage.setItem('sacchi-admin-logout','other-tab-logout');
 fireEvent(window,new StorageEvent('storage',{key:'sacchi-admin-logout',newValue:'other-tab-logout'}));
 await screen.findByLabelText('Username');
 expect(localStorage.getItem('sacchi-admin-token')).toBeNull();
});
test('an already-open tab adopts a login from another tab',async()=>{
 render(<MemoryRouter initialEntries={['/customercreation']}><><App/><RouteLocation/></></MemoryRouter>);
 const profile={uname:'tester',name:'Test User',menuList:menus(),companyMenus:{1:menus()},defaultCompanyCode:'1',jwtRequired:true};
 localStorage.setItem('sacchi-admin-token','test-token');
 localStorage.setItem('sacchi-admin-expires-at',String(Date.now()+60*60*1000));
 localStorage.setItem('sacchi-admin-last-activity',String(Date.now()));
 localStorage.setItem('sacchi-admin-profile',JSON.stringify(profile));
 fireEvent(window,new StorageEvent('storage',{key:'sacchi-admin-profile',newValue:JSON.stringify(profile)}));
 await screen.findByText('Create a customer booking or agreement');
 expect(screen.getByTestId('route-location').textContent).toBe('/customercreation');
});
test('All Companies transaction permissions allow add and update when granted',async()=>{
 const companyMenus=[...menus(),{id:12,name:'Transaction Entry',page:'transaction',canView:'Y',canEdit:'Y',canDelete:'Y'}];
 localStorage.setItem('sacchi-admin-profile',JSON.stringify({uname:'tester',name:'Test User',menuList:companyMenus,companyMenus:{0:companyMenus},defaultCompanyCode:'0',jwtRequired:true}));
 localStorage.setItem('sacchi-admin-token','test-token');
 localStorage.setItem('sacchi-admin-expires-at',String(Date.now()+60*60*1000));
 localStorage.setItem('sacchi-admin-last-activity',String(Date.now()));
 localStorage.setItem('SelectedCpUser','tester');localStorage.setItem('SelectedCpCode','0');
 render(<MemoryRouter initialEntries={['/transaction']}><App/></MemoryRouter>);
 await waitFor(()=>expect(requests.some(request=>request.path.endsWith('/GetTransactionPageData'))).toBe(true));
 await screen.findByRole('heading',{name:'Transaction Entry'});
 await screen.findByLabelText(/Transaction Type/);
 expect(screen.getByRole('button',{name:'Refresh transaction details'})).toBeTruthy();
 expect(screen.queryByText('View Only Access — you cannot add, update or delete transactions.')).toBeNull();
});
test('All Companies customer statement allows follow-ups when the follow-up menu grants edit',async()=>{
 const companyMenus=[...menus(),{id:54,name:'Customer Statement',page:'customerstatement',canView:'Y',canEdit:'N',canDelete:'N'},{id:55,name:'Follow-Up Details',page:'followupcustomerdetails',canView:'Y',canEdit:'Y',canDelete:'N'}];
 localStorage.setItem('sacchi-admin-profile',JSON.stringify({uname:'tester',name:'Test User',menuList:companyMenus,companyMenus:{0:companyMenus},defaultCompanyCode:'0',jwtRequired:true}));
 localStorage.setItem('sacchi-admin-token','test-token');
 localStorage.setItem('sacchi-admin-expires-at',String(Date.now()+60*60*1000));
 localStorage.setItem('sacchi-admin-last-activity',String(Date.now()));
 localStorage.setItem('SelectedCpUser','tester');localStorage.setItem('SelectedCpCode','0');
 render(<MemoryRouter initialEntries={['/customerstatement']}><App/></MemoryRouter>);
 await waitFor(()=>expect(requests.some(request=>request.path.endsWith('/GetCustomerStatement')&&request.params.get('srno')==='0')).toBe(true));
 await screen.findByRole('button',{name:'View customer statement'});
 fireEvent.click(screen.getByRole('button',{name:'View customer statement'}));
 fireEvent.change(await screen.findByLabelText(/Remark/),{target:{value:'Called customer'}});
 expect(document.getElementById('cs-follow-date')).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'Submit Follow-Up'}));
 await waitFor(()=>expect(requests.some(request=>request.path.endsWith('/SaveFollowUp'))).toBe(true));
 const savedFollowUp=requests.find(request=>request.path.endsWith('/SaveFollowUp'));
 expect(savedFollowUp.options.body.has('cpCode')).toBe(false);
 expect(savedFollowUp.options.body.get('srno')).toBe('42');
 expect(savedFollowUp.options.body.get('remark')).toBe('Called customer');
});
test('project edits preserve ID, company and existing image; permission changes disable edits',async()=>{
 await login();await project();fireEvent.click(document.querySelector('.project-form-dialog [aria-label="Close"]'));expect(document.querySelector('.project-form-dialog').open).toBe(false);fireEvent.click(screen.getByRole('button',{name:'Edit',exact:true}));
 await screen.findByRole('button',{name:'Update Project',exact:true});
 fireEvent.change(document.getElementById('pr-NAME'),{target:{value:'Updated project'}});
 let confirmProject;
 const fire=vi.fn(()=>fire.mock.calls.length === 1
  ? new Promise(resolve=>{confirmProject=resolve;})
  : Promise.resolve({isConfirmed:true}));
 window.Swal={fire,close:vi.fn(),showLoading:vi.fn()};
 fireEvent.submit(document.getElementById('pr-NAME').closest('form'));
 await waitFor(()=>expect(fire).toHaveBeenCalledTimes(1));
 const projectDialog=document.querySelector('.project-form-dialog');
 expect(projectDialog.open).toBe(true);
 expect(fire.mock.calls[0][0].target).toBe(projectDialog);
 confirmProject({isConfirmed:true});
 await waitFor(()=>expect(saved).toBe(true));
 expect(requests.find(r=>r.path.endsWith('/SaveProject')).options.body.get('txtimage1')).toBe('old.png');
 await company('SR (Sacchidanand Realities)');await screen.findByText('View only');
 expect(screen.queryByRole('button',{name:'Save Project',exact:true})).toBeNull();
 expect(requests.filter(r=>r.path.endsWith('/GetProjectDetails')).at(-1).params.get('cpCode')).toBe('2');
});
test('Plot Details reads company-scoped plot data and saves an edited plot through the JWT API',async()=>{
 await login();
 fireEvent.click(screen.getAllByRole('link',{name:'Plot Details'})[0]);
 await screen.findByRole('button',{name:'Add Plot',exact:true},{timeout:10000});
 expect(document.getElementById('plot-project')).toBeTruthy();
 fireEvent.click(document.getElementById('plot-project'));
 fireEvent.change(screen.getByLabelText('Search Select Project'),{target:{value:'Existing'}});
 fireEvent.click(screen.getByRole('option',{name:'Existing project (24)'}));
 await screen.findByText('A-1');
 fireEvent.click(screen.getByRole('button',{name:'Edit',exact:true}));
 await screen.findByRole('button',{name:'Update Plot',exact:true});
 fireEvent.change(screen.getByLabelText(/Plot No\./),{target:{value:'A-2'}});
 fireEvent.click(screen.getByRole('button',{name:'Update Plot',exact:true}));
 await waitFor(()=>expect(requests.some(r=>r.path.endsWith('/SavePlot'))).toBe(true));
 await waitFor(()=>expect(savedPlot.PLOT_NO).toBe('A-2'));
 expect(await screen.findByText('A-2')).toBeTruthy();
 expect(requests.some(r=>r.path.endsWith('/GetPlotPageData')&&r.params.get('cpCode')==='1')).toBe(true);
 expect(requests.some(r=>r.path.endsWith('/GetPlotData')&&r.params.get('projectCode')==='24')).toBe(true);
 expect(requests.some(r=>r.path.endsWith('/GetPlotBySrno')&&r.params.get('srno')==='81')).toBe(true);
 expect(requests.every(r=>r.path.includes('/ReactWebAPI/'))).toBe(true);
 expect(savedPlot.PLOT_NO).toBe('A-2');
});
test('Executive Details filters report rows and opens the JWT downline report',async()=>{
  await login();fireEvent.click(screen.getAllByRole('link',{name:'Executive Details'})[0]);
  await screen.findByText('Senior Person');
  const initialReport=requests.find(r=>r.path.endsWith('/GetExecutiveRegistrationReport'));
  expect(initialReport.params.get('fdate')).toBe('01/01/2021');
  expect(initialReport.params.get('tdate')).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
  expect(initialReport.params.get('cpCode')).toBe('1');
  fireEvent.change(screen.getByLabelText('From Date'),{target:{value:'01/02/2021'}});
  fireEvent.change(screen.getByLabelText('To Date'),{target:{value:'15/02/2021'}});
  fireEvent.change(screen.getByLabelText('Search By Userid/Name/Mobile'),{target:{value:'SENIOR001'}});
  fireEvent.click(screen.getByRole('button',{name:'Search',exact:true}));
  await waitFor(()=>expect(requests.filter(r=>r.path.endsWith('/GetExecutiveRegistrationReport')).length).toBeGreaterThan(1));
  const filtered=requests.filter(r=>r.path.endsWith('/GetExecutiveRegistrationReport')).at(-1);
  expect(filtered.params.get('fdate')).toBe('01/02/2021');expect(filtered.params.get('tdate')).toBe('15/02/2021');expect(filtered.params.get('search')).toBe('SENIOR001');
  fireEvent.click(screen.getByRole('button',{name:'View',exact:true}));
  await screen.findByText('Executive Downline Details (Group-A)');await screen.findByText('Member One');
  expect(requests.some(r=>r.path.endsWith('/GetRegistrationDownline')&&r.params.get('memberCode')==='8')).toBe(true);
  expect(screen.getByRole('button',{name:'Edit',exact:true})).toBeTruthy();
 });
 test('Executive Details Edit preserves the selected member and prefills the Create Executive form',async()=>{
  await login();fireEvent.click(screen.getAllByRole('link',{name:'Executive Details'})[0]);
  await screen.findByText('Senior Person');
  fireEvent.click(screen.getByRole('button',{name:'Edit',exact:true}));
  await waitFor(()=>expect(requests.some(r=>r.path.endsWith('/GetCreateExecutivePageData')&&r.params.get('memberCode')==='8')).toBe(true));
  await screen.findByRole('button',{name:'Update Executive',exact:true});
  expect(screen.getByTestId('route-location').textContent).toBe('/createexecutive');
  expect(screen.getByLabelText('Executive Name*').value).toBe('Edited Executive');
  expect(screen.getByLabelText('Percentage (%)*').value).toBe('7');
  expect(screen.getByLabelText('Designation').value).toBe('Manager');
  expect(document.getElementById('exec-placement').value).toBe('R');
  expect(document.getElementById('exec-sponsor').textContent).toContain('SENIOR000 - Other Person');
  expect(document.getElementById('exec-branch').textContent).toBe('WEST BRANCH');
  fireEvent.click(screen.getByRole('button',{name:'Update Executive',exact:true}));
  await screen.findByText('Executive updated successfully');
  expect(savedExecutive.MEMB_CODE).toBe('8');
  expect(savedExecutive.PLACEMENT).toBe('R');
 });
 test('Top Leader Details uses its own menu permission and RegistrationReport flag',async()=>{
  await login();fireEvent.click(screen.getAllByRole('link',{name:'Top Leader Details'})[0]);
  expect(await screen.findAllByText('Top Leader Executive Details')).toHaveLength(2);
  await waitFor(()=>expect(requests.some(r=>r.path.endsWith('/GetExecutiveRegistrationReport')&&r.params.get('topLeader')==='true')).toBe(true));
  expect(requests.every(r=>r.path.includes('/ReactWebAPI/'))).toBe(true);
 });
 test('Create Executive loads sponsors and downline, then saves through the JWT API',async()=>{
 await login();fireEvent.click(screen.getAllByRole('link',{name:'Create Executive'})[0]);
 await screen.findByRole('button',{name:'Create Executive',exact:true},{timeout:10000});
 fireEvent.click(screen.getByRole('button',{name:'Senior *'}));
 fireEvent.change(screen.getByLabelText('Search Senior'),{target:{value:'Senior Person'}});
 expect(screen.queryByRole('option',{name:'SENIOR000 - Other Person'})).toBeNull();
 fireEvent.click(screen.getByRole('option',{name:'SENIOR001 - Senior Person'}));
 await screen.findByText('Member One');
 expect(screen.getAllByText('4')).toHaveLength(2);
 fireEvent.change(screen.getByLabelText('Executive Name*'),{target:{value:'New Executive'}});
 fireEvent.change(screen.getByLabelText('Contact No.'),{target:{value:'9852639966'}});
 fireEvent.blur(screen.getByLabelText('Contact No.'));
 await screen.findByText('Mobile Match');
 fireEvent.change(screen.getByLabelText('Percentage (%)*'),{target:{value:'3'}});
 fireEvent.click(screen.getByRole('button',{name:'Create Executive',exact:true}));
 await screen.findByText('Executive added successfully');
 expect(requests.some(r=>r.path.endsWith('/GetCreateExecutivePageData')&&r.params.get('cpCode')==='1')).toBe(true);
 expect(requests.some(r=>r.path.endsWith('/GetExecutiveDownline')&&r.params.get('memberCode')==='8')).toBe(true);
 expect(requests.some(r=>r.path.endsWith('/SaveExecutive'))).toBe(true);
 expect(savedExecutive.MEMB_NAME).toBe('New Executive');
 expect(savedExecutive.BRANCH_CODE).toBe('1');
 expect(savedExecutive.SPON_CODE).toBe('8');
 expect(savedExecutive.PLACEMENT).toBe('L');
 expect(savedExecutive.COMMPER).toBe('3');
 expect(requests.every(r=>r.path.includes('/ReactWebAPI/'))).toBe(true);
});
test('Customer Entry Modify loads company projects, filters the report and shows customer details through the JWT API',async()=>{
 await login();fireEvent.click(screen.getAllByRole('link',{name:'Customer Entry Modify'})[0]);
 await screen.findByText('Alice Customer');
 fireEvent.click(screen.getByRole('button',{name:'Add Entry'}));
 expect(screen.getByTestId('route-location').textContent).toBe('/customercreation');
 fireEvent.click(screen.getAllByRole('link',{name:'Customer Entry Modify'})[0]);
 await screen.findByText('Alice Customer');
 fireEvent.click(document.getElementById('customer-entry-project'));
 fireEvent.change(screen.getByLabelText('Search Select Project'),{target:{value:'Existing'}});
 fireEvent.click(screen.getByRole('option',{name:'Existing project'}));
 const initial=requests.find(r=>r.path.endsWith('/GetAgreementExecutiveReport'));
 expect(initial.params.get('cpCode')).toBe('1');expect(initial.params.get('projectCode')).toBe('0');expect(initial.params.get('status')).toBe('N');
 expect(screen.getAllByRole('row')).toHaveLength(11);
 expect(screen.queryByText('Customer 11')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Next'}));
 expect(screen.getByText('Customer 11')).toBeTruthy();
 fireEvent.change(screen.getByLabelText('Rows per page'),{target:{value:'25'}});
 expect(screen.getByText('Customer 12')).toBeTruthy();
 expect(screen.getByText('Showing 1–12 of 12 entries')).toBeTruthy();
 fireEvent.click(document.getElementById('customer-entry-status'));
 fireEvent.change(screen.getByLabelText('Search Status'),{target:{value:'All'}});
 fireEvent.click(screen.getByRole('option',{name:'All',exact:true}));
 fireEvent.change(screen.getByLabelText('Search By Name/Mobile'),{target:{value:'Alice'}});
 fireEvent.click(screen.getByRole('button',{name:'Search',exact:true}));
 await waitFor(()=>expect(requests.filter(r=>r.path.endsWith('/GetAgreementExecutiveReport')).length).toBeGreaterThan(1));
 const filtered=requests.filter(r=>r.path.endsWith('/GetAgreementExecutiveReport')).at(-1);
 expect(filtered.params.get('status')).toBe('A');expect(filtered.params.get('projectCode')).toBe('24');expect(filtered.params.get('search')).toBe('Alice');
 fireEvent.click(screen.getAllByRole('button',{name:'Customer Details'})[0]);
 expect(await screen.findByText('Customer Code')).toBeTruthy();expect(screen.getByText('33')).toBeTruthy();
 expect(screen.getByText('Mr Alice M Customer')).toBeTruthy();expect(screen.getByText('Test Address')).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'Edit Customer'}));
 fireEvent.change(screen.getByLabelText('First Name *'),{target:{value:'Alicia'}});
 fireEvent.click(screen.getByRole('button',{name:'Update Customer'}));
 await screen.findByText('Customer updated successfully.');
 expect(savedCustomer.get('FIRST_NAME')).toBe('Alicia');expect(savedCustomer.get('CUST_CODESRNO')).toBe('33');
 expect(requests.some(r=>r.path.endsWith('/SaveCustomerEntry'))).toBe(true);
 expect(requests.every(r=>r.path.includes('/ReactWebAPI/'))).toBe(true);
},30000);
test('Customer Entry Modify loads plot details and edits executive hierarchy through JWT APIs',async()=>{
 await login();fireEvent.click(screen.getAllByRole('link',{name:'Customer Entry Modify'})[0]);
 await screen.findByText('Alice Customer');
 fireEvent.click(screen.getAllByRole('button',{name:'Plot Details'})[0]);
 expect(await screen.findByText('Existing project')).toBeTruthy();
 expect(screen.getByText('600')).toBeTruthy();
 expect(requests.some(r=>r.path.endsWith('/GetAgreementPlotDetails')&&r.params.get('srno')==='51')).toBe(true);
 fireEvent.click(screen.getAllByRole('button',{name:'Close'})[0]);
 fireEvent.click(screen.getAllByRole('button',{name:'Edit Executive'})[0]);
 expect(await screen.findByText('600*1000=600000')).toBeTruthy();
 expect(requests.filter(r=>r.path.endsWith('/GetAgreementPlotDetails')&&r.params.get('srno')==='51')).toHaveLength(2);
 expect(await screen.findByText('Commission total')).toBeTruthy();
 fireEvent.change(screen.getByLabelText('Taken percent for Senior Person'),{target:{value:'3.5'}});
 fireEvent.click(screen.getByRole('button',{name:'Update Assignment'}));
 await screen.findByText('Executive updated successfully.');
 expect(savedAgreementExecutive).toBeInstanceOf(Blob);
 expect(savedAgreementExecutive.type).toBe('application/json');
 expect(requests.some(r=>r.path.endsWith('/GetAgreementExecutivePageData')&&r.params.get('cpCode')==='1')).toBe(true);
 expect(requests.some(r=>r.path.endsWith('/SaveAgreementExecutive'))).toBe(true);
});
test('Customer Entry Modify allows executive edits in All Companies using the row company code',async()=>{
 await login();await company('All (All Companies)');
 fireEvent.click(screen.getAllByRole('link',{name:'Customer Entry Modify'})[0]);
 await screen.findByText('Alice Customer');
 fireEvent.click(screen.getAllByRole('button',{name:'Edit Executive'})[0]);
 expect(await screen.findByText('Commission total')).toBeTruthy();
 expect(requests.some(r=>r.path.endsWith('/GetAgreementExecutivePageData')&&r.params.get('cpCode')==='1')).toBe(true);
 fireEvent.click(screen.getByRole('button',{name:'Update Assignment'}));
 await screen.findByText('Executive updated successfully.');
 const savedForm=await new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(JSON.parse(reader.result));
  reader.onerror=reject;
  reader.readAsText(savedAgreementExecutive);
 });
 expect(savedForm.CPCODE).toBe('1');
 expect(savedForm.SCOPE_CPCODE).toBe('0');
});
test('Reusable agreement preview prints only the selected Customer Entry agreement',async()=>{
 await login();fireEvent.click(screen.getAllByRole('link',{name:'Customer Entry Modify'})[0]);
 await screen.findByText('Alice Customer');fireEvent.click(screen.getAllByRole('button',{name:'View Agreement'})[0]);
 const frame=await screen.findByTitle('Agreement preview');
 await waitFor(()=>expect(screen.getByRole('button',{name:/Print Agreement/}).disabled).toBe(false));
 expect(frame.getAttribute('srcdoc')).toContain('class="agreement-document"');
 expect(frame.getAttribute('srcdoc')).toContain('प्रस्तावित');
 expect(frame.getAttribute('srcdoc')).toContain('ALICE CUSTOMER');
 frame.contentWindow.print=vi.fn();fireEvent.click(screen.getByRole('button',{name:/Print Agreement/}));
 expect(frame.contentWindow.print).toHaveBeenCalledOnce();
 expect(requests.some(r=>r.path.endsWith('/GetAgreementDetailsForPreview')&&r.params.get('srno')==='51'&&r.params.get('cpCode')==='1')).toBe(true);
});
test('Plot Order Details opens and prints the shared agreement preview',async()=>{
 await login();fireEvent.click(screen.getAllByRole('link',{name:'Plot Order Details'})[0]);
 await screen.findByText('Alice Customer');
 expect(requests.some(r=>r.path.endsWith('/GetPlotOrderDetailsPageData')&&r.params.get('cpCode')==='1'&&r.params.get('projectCode')==='0')).toBe(true);
 fireEvent.click(screen.getByRole('button',{name:'Agreement'}));
 const frame=await screen.findByTitle('Agreement preview');
 await waitFor(()=>expect(screen.getByRole('button',{name:/Print Agreement/}).disabled).toBe(false));
 frame.contentWindow.print=vi.fn();fireEvent.click(screen.getByRole('button',{name:/Print Agreement/}));
 expect(frame.contentWindow.print).toHaveBeenCalledOnce();
 expect(requests.some(r=>r.path.endsWith('/GetAgreementDetailsForPreview')&&r.params.get('srno')==='51'&&r.params.get('cpCode')==='1')).toBe(true);
});
test('Customer Creation opens in Add mode and submits the selected customer, project and plot',async()=>{
 await login();fireEvent.click(screen.getAllByRole('link',{name:'Customer Creation'})[0]);
 await screen.findByText('Create a customer booking or agreement');
 expect(screen.getByTestId('route-location').textContent).toBe('/customercreation');
 expect(screen.getByRole('button',{name:'Refresh'})).toBeTruthy();
 fireEvent.click(document.getElementById('cc-customer'));
 fireEvent.change(screen.getByLabelText('Search Select Customer'),{target:{value:'Alice'}});
 fireEvent.click(screen.getByRole('option',{name:'Alice Customer - 9876543210'}));
 fireEvent.click(document.getElementById('cc-branch'));
 fireEvent.click(screen.getByRole('option',{name:'MAIN'}));
 fireEvent.click(document.getElementById('cc-project'));
 fireEvent.click(screen.getByRole('option',{name:'Existing project'}));
 await waitFor(()=>expect(requests.some(r=>r.path.endsWith('/GetCustomerCreationPlots'))).toBe(true));
 fireEvent.click(document.getElementById('cc-plot'));
 fireEvent.click(await screen.findByRole('option',{name:'Plot No A-1'}));
 fireEvent.click(document.getElementById('cc-status'));
 fireEvent.click(screen.getByRole('option',{name:'Agreement'}));
 fireEvent.change(screen.getByLabelText('Booking Date *'),{target:{value:'2026-03-10'}});
 fireEvent.change(screen.getByLabelText('Agreement Date *'),{target:{value:'2026-03-10'}});
 fireEvent.change(screen.getByLabelText('EMI Start Date *'),{target:{value:'2026-04-10'}});
 fireEvent.click(screen.getByRole('button',{name:'Save Customer Entry'}));
 await waitFor(()=>expect(savedSaleOrder).toBeTruthy());
 expect(savedSaleOrder.get('SRNO')).toBe('0');
 expect(savedSaleOrder.get('CUST_CODE')).toBe('33');
 expect(savedSaleOrder.get('PROJECT_CODE')).toBe('24');
 expect(savedSaleOrder.get('PLOT_NO')).toBe('81');
 expect(savedSaleOrder.get('TokenType')).toBe('');
 expect(requests.every(r=>r.path.includes('/ReactWebAPI/'))).toBe(true);
});
test('Customer Creation edits customer details through the profile dialog',async()=>{
 await login();fireEvent.click(screen.getAllByRole('link',{name:'Customer Creation'})[0]);
 await screen.findByText('Create a customer booking or agreement');
 fireEvent.click(document.getElementById('cc-customer'));
 fireEvent.click(screen.getByRole('option',{name:'Alice Customer - 9876543210'}));
 fireEvent.click(screen.getByRole('button',{name:'View / Edit Customer'}));
 await screen.findByRole('button',{name:'Update Customer'});
 expect(screen.getByLabelText(/First Name/).value).toBe('Alice');
 fireEvent.change(screen.getByLabelText(/First Name/),{target:{value:'Alicia'}});
 fireEvent.blur(document.getElementById('cc-MOBILE_NO'));
 await waitFor(()=>expect(requests.some(r=>r.path.endsWith('/CheckCustomerCreationMobile')&&r.params.get('mobileNo')==='9876543210')).toBe(true));
 fireEvent.click(screen.getByRole('button',{name:'Update Customer'}));
 await screen.findByText('Customer updated successfully.');
 expect(savedCustomerProfile.get('FIRST_NAME')).toBe('Alicia');
 expect(savedCustomerProfile.get('CUST_CODESRNO')).toBe('33');
 expect(requests.some(r=>r.path.endsWith('/SaveCustomerCreationCustomer'))).toBe(true);
});
test('Modify navigates without an SRNO in the URL and submits the loaded entry as an update',async()=>{
 await login();fireEvent.click(screen.getAllByRole('link',{name:'Customer Entry Modify'})[0]);
 await screen.findByText('Alice Customer');
 fireEvent.click(screen.getAllByRole('button',{name:'Modify',exact:true})[0]);
 await screen.findByRole('button',{name:'Update Customer Entry'});
 expect(screen.getByTestId('route-location').textContent).toBe('/customercreation');
 expect(requests.some(r=>r.path.endsWith('/GetCustomerCreationSaleOrder')&&r.params.get('srno')==='51')).toBe(true);
 expect(['2026-03-10','10/03/2026']).toContain(screen.getByLabelText('Booking Date *').value);
 fireEvent.change(screen.getByLabelText('Remark'),{target:{value:'Updated'}});
 fireEvent.click(screen.getByRole('button',{name:'Update Customer Entry'}));
 await waitFor(()=>expect(savedSaleOrder).toBeTruthy());
 expect(savedSaleOrder.get('SRNO')).toBe('51');
 expect(savedSaleOrder.get('CUST_CODE')).toBe('33');
 expect(savedSaleOrder.get('REMARK')).toBe('Updated');
});
test('Company Bank Master loads, edits, saves and changes bank status through the JWT API',async()=>{
 await login();fireEvent.click(screen.getAllByRole('link',{name:'Company Bank Master'})[0]);
 await screen.findByRole('button',{name:'Save Bank',exact:true},{timeout:10000});
 await screen.findByText('Existing account');
 fireEvent.click(screen.getByRole('button',{name:'Edit',exact:true}));
 await screen.findByRole('button',{name:'Update Bank',exact:true});
 fireEvent.change(screen.getByLabelText(/Account Name/),{target:{value:'Updated account'}});
 fireEvent.click(screen.getByRole('button',{name:'Update Bank',exact:true}));
 await screen.findByText('Bank updated successfully');
 expect(requests.some(r=>r.path.endsWith('/GetCompanyBanks')&&r.params.get('cpCode')==='1')).toBe(true);
 expect(requests.some(r=>r.path.endsWith('/GetCompanyBankBySrno')&&r.params.get('srno')==='7')).toBe(true);
 expect(requests.some(r=>r.path.endsWith('/SaveCompanyBank'))).toBe(true);
 fireEvent.click(screen.getAllByRole('button',{name:'Inactive',exact:true}).at(-1));
 await screen.findByText('Bank status updated');
 expect(requests.some(r=>r.path.endsWith('/UpdateCompanyBankStatus'))).toBe(true);
 expect(requests.every(r=>r.path.includes('/ReactWebAPI/'))).toBe(true);
});
test('All Companies cannot load project APIs; failed loads can retry; 401 clears login',async()=>{
 await login();await project();const before=requests.length;
 await company('All (All Companies)');await screen.findByText(/Please select a specific company/);
 expect(requests.slice(before).some(r=>r.path.includes('GetProject'))).toBe(false);
 await company('JSR (Jai Sacchidanand Realities)');await screen.findByText('Existing project');
 fail=true;fireEvent.click(screen.getByRole('button',{name:'Refresh',exact:true}));await screen.findByText('Test database error');
 fail=false;fireEvent.click(screen.getByRole('button',{name:'Retry',exact:true}));await screen.findByText('Existing project');
 expire=true;fireEvent.click(screen.getByRole('button',{name:'Refresh',exact:true}));await screen.findByLabelText('Username');
 expect(localStorage.getItem('sacchi-admin-profile')).toBeNull();
 expect(localStorage.getItem('sacchi-admin-token')).toBeNull();
 expect(localStorage.getItem('sacchi-admin-expires-at')).toBeNull();
 expect(localStorage.getItem('sacchi-admin-last-activity')).toBeNull();
});
