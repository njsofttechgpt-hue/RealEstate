# VR08 — Project Details (menu ID 20)

## React frontend

- `src/pages/projectdetails.jsx` and `src/pages/projectdetails.css`: new compact Velzon Project Details UI.
- `src/services/sacchidanandApi.js`: four JWT-only project APIs.
- Project route: `http://localhost:5173/projectdetails` (React Router; no legacy MVC navigation).
- Company selection comes from existing VR07 Theme Customizer or vertical menu; `SelectedCpCode` / `SelectedCpName` remain UI preferences.
- Forms and table are hidden when the API returns `canView=false`; the backend must independently enforce permissions.
- Project form is shown only when `canEdit=true`. Add/edit image field accepts JPG/PNG/GIF to 2 MB.
- Existing dashboard, horizontal/vertical layouts, role-based menus, and placeholder pages remain unchanged.

## Backend integration — important

Copy only the new members in `backend/ReactWebAPI_ProjectActions.cs.txt` into your existing `ReactWebAPIController` class. No C# code was changed inside this frontend ZIP.

Four `Bearer` actions:

1. `GET /ReactWebAPI/GetProjectPageData?cpCode=...` returns `{data:{permission:{canView,canEdit,canDelete},branches:[...],banks:[...],nextProjectCode:'...'}}`.
2. `GET /ReactWebAPI/GetProjectDetails?cpCode=...` returns `{data:[...]}`.
3. `GET /ReactWebAPI/GetProjectBySrno?cpCode=...&srno=...` returns `{data:{...project fields}}`.
4. `POST /ReactWebAPI/SaveProject` (Bearer + `multipart/form-data`) returns `{success:true,message:'...'}`.

### Must verify before running project list

The uploaded Razor view calls `/Report/GetProjectDetails` but does **not** contain that controller action's `@MODE` and stored-procedure name. The backend snippet has a clearly marked placeholder `ProjectDetailsListMode = "GET_PROJECT_DETAILS"` and `_PROJECT_MASTER`. **Replace those with the exact existing DAL calls from `ReportController.GetProjectDetails` before deploying**, otherwise project lists may fail. Do not add new stored procedures or invent modes.

### Must verify the bank column

The original view loads `_COMPANY_ACCOUNT_MASTER / ACTIVE_BANK_LIST`. For safe multi-company isolation, the snippet intentionally requires a `CPCODE` column in the bank result to filter bank choices. If your current mode does not return `CPCODE`, adapt this getter to your existing company-filtered bank mode before using it. No database schema change is required if such a mode already exists.

### Branch field

The Razor page displays `BRANCH_CODE`, but its supplied MVC POST action does not include `@BRANCH_CODE` in `UPDATE_PROJECT_DETAILS`. The React form preserves the field without modifying the SQL contract. Confirm how your existing stored procedure associates a branch before expecting a changed branch to persist.

### Image storage

The snippet uses the existing `/Images` location when available and `wwwroot/Images` otherwise. Confirm the live deployment serves the directory at `/Images` and that the process has appropriate write permissions; do not expose private directories.

### Authentication

Each endpoint must use `[Authorize(AuthenticationSchemes = "Bearer")]`; ensure the JWT Bearer handler is registered in Program.cs and uses the same signing settings as `JwtTokenHelper`. Company membership and page permissions are checked on the server for every request.

## Run React

```powershell
npm install
npm run dev
```

Only frontend JSX syntax and archive integrity can be verified in this environment. No SQL execution, production mutation, or live authenticated tests were performed.
