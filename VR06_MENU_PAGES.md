# VR06 — API menu pages in React

This release creates a dedicated React `.jsx` file for every actionable leaf menu in the supplied `AppLogin.menuList` snapshot, excluding the dashboard (already implemented) and Logout (an action).

- **Example:** Menu ID `22` / Token Order / original URL `/Admin/TokenOrder` -> `src/pages/tokenorder.jsx`, React URL `/tokenorder`.
- **48 new placeholder components**, all named in lower case with no spaces.
- **One central temporary page registry:** `src/data/menuPages.json` stores menu ID, title, original MVC URL (reference only), Remix icon, and route slug.
- Menu clicks use React Router `navigate` within this app; they **never redirect to the MVC URL**.
- API-provided menu ordering, visibility and icons are not modified. The page permissions shown by React are only UI controls; backend access still requires server authorization.
- Dashboard and Logout maintain their existing handling.
- If the backend adds an unknown new menu ID, React shows an in-app temporary placeholder at `/menu/{id}`; create a dedicated page when you are ready to implement it.
- Page placeholders do not make API/database calls or submit changes. Future integrations can be developed one component at a time.

To run: `npm install && npm run dev`. `.env` retains `VITE_URL=https://idcard.njsofttech.in`.

## Pages

| ID | Name | React component | Local route | Previous MVC URL (reference only) |
|---|---|---|---|---|
| 20 | Project Details | `src/pages/projectdetails.jsx` | `/projectdetails` | `/Admin/AddUpdateProject` |
| 18 | Plot Details | `src/pages/plotdetails.jsx` | `/plotdetails` | `/Admin/AddUpdatePlot` |
| 51 | Company Bank Master | `src/pages/companybankmaster.jsx` | `/companybankmaster` | `/Admin/AddUpdateCompanyBank` |
| 61 | Plot Hold Control Panel | `src/pages/plotholdcontrolpanel.jsx` | `/plotholdcontrolpanel` | `/Report/PlotTempBookDetails` |
| 13 | Create Executive | `src/pages/createexecutive.jsx` | `/createexecutive` | `/Admin/CreateMember` |
| 17 | Executive Details | `src/pages/executivedetails.jsx` | `/executivedetails` | `/Admin/RegistrationReport` |
| 56 | Top Leader Details | `src/pages/topleaderdetails.jsx` | `/topleaderdetails` | `/Admin/RegistrationReport/TopLeader` |
| 47 | Exective Replace Chain | `src/pages/exectivereplacechain.jsx` | `/exectivereplacechain` | `/Admin/ReplaceChain` |
| 22 | Token Order | `src/pages/tokenorder.jsx` | `/tokenorder` | `/Admin/TokenOrder` |
| 21 | Token Details | `src/pages/tokendetails.jsx` | `/tokendetails` | `/Report/TokenOrderDetails` |
| 38 | Group Details | `src/pages/groupdetails.jsx` | `/groupdetails` | `/Admin/AddUpdateGroup` |
| 14 | Customer Creation | `src/pages/customercreation.jsx` | `/customercreation` | `/Admin/SaleOrder` |
| 19 | Plot Order Details | `src/pages/plotorderdetails.jsx` | `/plotorderdetails` | `/Report/SaleOrderDetails` |
| 15 | Customer Details | `src/pages/customerdetails.jsx` | `/customerdetails` | `/Report/CustomerDetails` |
| 16 | Customer Entry Modify | `src/pages/customerentrymodify.jsx` | `/customerentrymodify` | `/Report/AggrementExecutiveEntry` |
| 37 | Agreement Upload Details | `src/pages/agreementuploaddetails.jsx` | `/agreementuploaddetails` | `/Report/AgreementUploadReport` |
| 46 | Upload Document | `src/pages/uploaddocument.jsx` | `/uploaddocument` | `/Admin/AddDocument` |
| 53 | Booking Payment Status | `src/pages/bookingpaymentstatus.jsx` | `/bookingpaymentstatus` | `/Report/BookingPaymentStatus` |
| 12 | Transaction | `src/pages/transaction.jsx` | `/transaction` | `/Admin/TransactionEntry` |
| 54 | Customer Statement | `src/pages/customerstatement.jsx` | `/customerstatement` | `/Admin/ProjectCustomerStatement` |
| 55 | Follow Up Details | `src/pages/followupdetails.jsx` | `/followupdetails` | `/Admin/FollowUpCustomerDetails` |
| 3 | Daily Collection Register | `src/pages/dailycollectionregister.jsx` | `/dailycollectionregister` | `/Report/CollectionStatement` |
| 10 | Sale Agent Commission | `src/pages/saleagentcommission.jsx` | `/saleagentcommission` | `/Report/ExectivePaymentDetails` |
| 25 | Sale Agent Commission 2 | `src/pages/saleagentcommission2.jsx` | `/saleagentcommission2` | `/Report/ExeccuteCustomerPlotDetails` |
| 5 | Exective Commission | `src/pages/exectivecommission.jsx` | `/exectivecommission` | `/Report/ExeccuteCommission` |
| 62 | Executive Advance Details | `src/pages/executiveadvancedetails.jsx` | `/executiveadvancedetails` | `/Report/AdvanceReport/Executive` |
| 58 | Leader Customer Statement | `src/pages/leadercustomerstatement.jsx` | `/leadercustomerstatement` | `/Report/LeaderStatement` |
| 59 | Leader Commission All | `src/pages/leadercommissionall.jsx` | `/leadercommissionall` | `/Report/LeaderCustomerPlotDetails` |
| 60 | All Leader Commission | `src/pages/allleadercommission.jsx` | `/allleadercommission` | `/Report/LeaderCommission` |
| 29 | Sale Franchise Commission | `src/pages/salefranchisecommission.jsx` | `/salefranchisecommission` | `/Report/FranchisePaymentDetails` |
| 30 | Sale Franchise Commission 2 | `src/pages/salefranchisecommission2.jsx` | `/salefranchisecommission2` | `/Report/FranchiseCustomerPlotDetails` |
| 31 | Franchise Commission | `src/pages/franchisecommission.jsx` | `/franchisecommission` | `/Report/FranchiseCommission` |
| 32 | Franchise Customer Details | `src/pages/franchisecustomerdetails.jsx` | `/franchisecustomerdetails` | `/Report/FranchiseCustomerDetails` |
| 33 | Franchise Master | `src/pages/franchisemaster.jsx` | `/franchisemaster` | `/Admin/AddUpdateFranchise` |
| 48 | Customer Due Summary | `src/pages/customerduesummary.jsx` | `/customerduesummary` | `/Report/CustomerDueSummary` |
| 49 | Last Month Due | `src/pages/lastmonthdue.jsx` | `/lastmonthdue` | `/Report/LastMonthDueSummary` |
| 36 | EMI Paid/Unpaid Details | `src/pages/emipaidunpaiddetails.jsx` | `/emipaidunpaiddetails` | `/Report/NoEMIPaidCustomerDetails` |
| 52 | Followup Details | `src/pages/followupdetails52.jsx` | `/followupdetails52` | `/Report/FollowUpReport` |
| 63 | Send SMS/Whatsaap | `src/pages/sendsmswhatsaap.jsx` | `/sendsmswhatsaap` | `/Notification/SendSmsWhatsApp` |
| 41 | Send Notification/SMS | `src/pages/sendnotificationsms.jsx` | `/sendnotificationsms` | `/Notification/SendNotification` |
| 42 | Notification List | `src/pages/notificationlist.jsx` | `/notificationlist` | `/Notification/NotificationList` |
| 44 | Create Event | `src/pages/createevent.jsx` | `/createevent` | `/Form/CreateEvent` |
| 45 | Event Users List | `src/pages/eventuserslist.jsx` | `/eventuserslist` | `/Form/EventRegisterDetails` |
| 50 | Booking Details | `src/pages/bookingdetails.jsx` | `/bookingdetails` | `/Form/BookingDetails` |
| 39 | Create Enquiry | `src/pages/createenquiry.jsx` | `/createenquiry` | `/Form/CreateMember` |
| 35 | Add User | `src/pages/adduser.jsx` | `/adduser` | `/Admin/AddUpdateMenu` |
| 26 | Upload Banner | `src/pages/uploadbanner.jsx` | `/uploadbanner` | `/Popup/PopupImgUpload` |
| 23 | Change Password | `src/pages/changepassword.jsx` | `/changepassword` | `/Login/ChangePass` |
