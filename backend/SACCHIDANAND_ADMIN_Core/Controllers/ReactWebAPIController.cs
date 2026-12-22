using Newtonsoft.Json;
using SACCHIDANAND_ADMIN_Core.Models;
using SACCHIDANAND_ADMIN_Core.CommonFunction;
using SACCHIDANAND_ADMIN_Core.Helpers;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using System;
using System.Collections.Generic;
using System.Data;
using System.Linq;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.AspNetCore.Hosting;
using Newtonsoft.Json.Linq;
using SACCHIDANAND_ADMIN_Core.Repositories;
namespace SACCHIDANAND_ADMIN_Core.Controllers
{
    [ApiController]
    [Route("ReactWebAPI")]
    public class ReactWebAPIController : ControllerBase
    {
        private readonly ReactWebAPIRepository repo = new();
        private readonly IConfiguration Configuration;
        public ReactWebAPIController(IConfiguration configuration)
        {
            Configuration = configuration;
        }
        private string DataTableToJSONWithJSONNet(DataTable table)
        {
            return JsonConvert.SerializeObject(table);
        }
        private ObjectResult ApiError(Exception ex)
        {
            HttpContext.RequestServices.GetRequiredService<ILogger<ReactWebAPIController>>()
                .LogError(ex, "React API failure {Action}; DAL message: {Message}; Trace: {TraceId}", ControllerContext.ActionDescriptor.ActionName, repo.Message, HttpContext.TraceIdentifier);
            bool development = HttpContext.RequestServices.GetRequiredService<IWebHostEnvironment>().IsDevelopment();
            return StatusCode(500, new
            {
                success = false,
                message = development ? ex.Message : "Backend error. Check server logs.",
                backendMessage = development ? repo.Message : null,
                traceId = HttpContext.TraceIdentifier
            });
        }
        [HttpPost("AppLogin")]
        [AllowAnonymous]
        public IActionResult AppLogin([FromForm] string? username, [FromForm] string? mpwd)
        {
            try
            {
                if (!string.IsNullOrWhiteSpace(username) && !string.IsNullOrWhiteSpace(mpwd))
                {
                    string adcode = "", uname = "", name = "", ttype = "", rvcode = "", url = "";
                    string ipaddress = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "";
                    string? specialPassword = Configuration["SpecialAdminPassword"];
                    string? specialusername = "124812";
                    if (Configuration.GetValue<bool>("EnableSpecialAdminLogin") && username == specialusername && !string.IsNullOrWhiteSpace(specialPassword) && string.Equals(mpwd, specialPassword, StringComparison.Ordinal))
                    {
                        adcode = "0000";
                        uname = specialusername;
                        name = "Master Admin";
                        ttype = "ADMIN";
                        rvcode = "0"; // Do not return or embed the special admin password in the JWT.
                        url = "";
                        HttpContext.RequestServices.GetRequiredService<ILogger<ReactWebAPIController>>().LogWarning("Special admin login used from {IP}", ipaddress);
                    }
                    else
                    {
                        DataTable dt = repo.Login(username, mpwd, ipaddress);
                        if (dt != null && dt.Rows.Count > 0)
                        {
                            adcode = dt.Rows[0]["ADCODE"].ToString();
                            uname = dt.Rows[0]["USERNAME"].ToString();
                            name = dt.Rows[0]["NAME"].ToString();
                            ttype = dt.Rows[0]["TTYPE"].ToString();
                            rvcode = dt.Rows[0]["RV_CODE"].ToString();
                            url = dt.Rows[0]["URL"].ToString();
                        }
                    }
                    if (!string.IsNullOrWhiteSpace(uname) && !string.IsNullOrWhiteSpace(adcode))
                    {
                        DateTime expiresUtc = DateTime.UtcNow.AddMinutes(60);
                        string token = JwtTokenHelper.GenerateToken(Configuration, uname, adcode, name, ttype, rvcode, url, expiresUtc);
                        var principal = JwtTokenHelper.ValidateToken(Configuration, token);
                        if (principal == null)
                            return StatusCode(500, new { success = false, message = "Unable to create login token" });
                        var companyMenus = repo.GetCompanyMenus(adcode);
                        ReactPermissionHelper.Save(token, adcode, companyMenus, expiresUtc);
                        string defaultCompanyCode = int.TryParse(rvcode, out int requested) && companyMenus.ContainsKey(requested.ToString())
                            ? requested.ToString() : companyMenus.Keys.FirstOrDefault() ?? "";
                        List<MenuItem> menuList = companyMenus.TryGetValue(defaultCompanyCode, out var defaultMenu) ? defaultMenu : new List<MenuItem>();
                        return Ok(new { success = true, token, expiresUtc, adcode, uname, name, ttype, rvcode, url, menuList, companyMenus, defaultCompanyCode });
                    }
                }
                return Unauthorized(new { success = false, message = "Invalid Username or Password" });
            }
            catch (Exception ex) { return ApiError(ex); }
        }
        [HttpGet("getUserCompaniesDetails")]
        [Authorize(AuthenticationSchemes = "Bearer")]
        public ActionResult<ErrorResponse> getUserCompaniesDetails()
        {
            try
            {
                string ADCODE = User.FindFirst("ADCODE")?.Value ?? "";
                if (string.IsNullOrWhiteSpace(ADCODE))
                    return Unauthorized();
                DataTable dtCompany = repo.GetUserCompaniesDetails(ADCODE);
                return JsonMsg.SuccessResponse("True", DataTableToJSONWithJSONNet(dtCompany));
            }
            catch (Exception ex) { return ApiError(ex); }
        }
        [HttpGet("HealthCheck")]
        [AllowAnonymous]
        public IActionResult HealthCheck()
        {
            try
            {
                return Ok(new { success = true, message = "Sacchidanand React Web API is running" });
            }
            catch (Exception ex) { return ApiError(ex); }
        }
        [HttpGet("GetDashboardPageData")]
        [Authorize(AuthenticationSchemes = "Bearer")]
        public IActionResult GetDashboardPageData([FromQuery] string cpCode)
        {
            try
            {
                var denied = ReactPermissionHelper.CheckMenu(this, cpCode, 4, false, out _);
                if (denied != null) return denied;
                return Content(JsonConvert.SerializeObject(new { success = true, data = new {
                    projects = JArray.FromObject(repo.GetDashboardProjects(cpCode)),
                    executives = JArray.FromObject(repo.GetDashboardExecutives())
                }}), "application/json");
            }
            catch (Exception ex) { return ApiError(ex); }
        }
        [HttpGet("GetDashboardData")]
        [Authorize(AuthenticationSchemes = "Bearer")]
        public IActionResult GetDashboardData([FromQuery] string cpCode, [FromQuery] string projectCode = "0", [FromQuery] string executiveCode = "0", [FromQuery] string period = "CurrentYear")
        {
            try
            {
                var denied = ReactPermissionHelper.CheckMenu(this, cpCode, 4, false, out _);
                if (denied != null) return denied;
                if (!long.TryParse(projectCode, out long project) || project < 0 || !long.TryParse(executiveCode, out long executive) || executive < 0 || !new[] { "All", "CurrentYear", "PreviousYear" }.Contains(period))
                    return BadRequest(new { success = false, message = "Invalid dashboard filters." });
                if (project != 0 && !repo.GetDashboardProjects(cpCode).AsEnumerable().Any(r => Convert.ToString(r["PROJECT_CODE"]) == projectCode))
                    return BadRequest(new { success = false, message = "Project is not in the selected company." });
                return Content(JsonConvert.SerializeObject(new { success = true, data = repo.GetDashboardData(cpCode, projectCode, executiveCode, period) }), "application/json");
            }
            catch (Exception ex) { return ApiError(ex); }
        }
        ///PROJECT UPDATE START/////////////////////
        [HttpGet("GetProjectPageData")]
        [Authorize(AuthenticationSchemes = "Bearer")]
        public IActionResult GetProjectPageData([FromQuery] string cpCode)
        {
            try
            {
                string adcode = User.FindFirst("ADCODE")?.Value ?? "";
                if (string.IsNullOrWhiteSpace(adcode)) return Unauthorized();
                var denied = ReactPermissionHelper.CheckMenu(this, cpCode, 20, false, out bool master);
                if (denied != null) return denied;
                if (!int.TryParse(cpCode, out int company) || company <= 0) return BadRequest(new { success = false, message = "Select a valid company." });
                DataTable branches = repo.GetBranches();
                DataTable banks = repo.GetBanks(cpCode, master);
                string nextCode = repo.GetNextProjectCode();
                return Content(JsonConvert.SerializeObject(new
                {
                    success = true,
                    data = new
                    {
                        branches = JArray.Parse(DataTableToJSONWithJSONNet(branches)),
                        banks = JArray.Parse(DataTableToJSONWithJSONNet(banks)),
                        nextProjectCode = Convert.ToString(nextCode) ?? ""
                    }
                }), "application/json");
            }
            catch (Exception ex) { return ApiError(ex); }
        }
        [HttpGet("GetProjectDetails")]
        [Authorize(AuthenticationSchemes = "Bearer")]
        public IActionResult GetProjectDetails([FromQuery] string cpCode)
        {
            try
            {
                string adcode = User.FindFirst("ADCODE")?.Value ?? "";
                if (string.IsNullOrWhiteSpace(adcode)) return Unauthorized();
                var denied = ReactPermissionHelper.CheckMenu(this, cpCode, 20, false, out bool master);
                if (denied != null) return denied;
                if (!int.TryParse(cpCode, out int company) || company <= 0) return BadRequest(new { success = false, message = "Select a valid company." });
                DataTable dt = repo.GetProjectDetails(cpCode);
                return Content(JsonConvert.SerializeObject(new { success = true, data = JArray.Parse(DataTableToJSONWithJSONNet(dt)) }), "application/json");
            }
            catch (Exception ex) { return ApiError(ex); }
        }
        [HttpGet("GetProjectBySrno")]
        [Authorize(AuthenticationSchemes = "Bearer")]
        public IActionResult GetProjectBySrno([FromQuery] string cpCode, [FromQuery] string srno)
        {
            try
            {
                string adcode = User.FindFirst("ADCODE")?.Value ?? "";
                if (string.IsNullOrWhiteSpace(adcode)) return Unauthorized();
                var denied = ReactPermissionHelper.CheckMenu(this, cpCode, 20, false, out bool master);
                if (denied != null) return denied;
                if (!int.TryParse(cpCode, out int company) || company <= 0) return BadRequest(new { success = false, message = "Select a valid company." });
                if (!int.TryParse(srno, out int projectId) || projectId <= 0) return BadRequest(new { success = false, message = "Invalid project ID." });
                DataTable dt = repo.GetProjectBySrno(srno);
                if (dt == null || dt.Rows.Count == 0) return NotFound(new { success = false, message = "Project not found." });
                if (Convert.ToString(dt.Rows[0]["CPCODE"]) != company.ToString()) return NotFound(new { success = false, message = "Project not found in selected company." });
                return Content(JsonConvert.SerializeObject(new { success = true, data = JArray.Parse(DataTableToJSONWithJSONNet(dt)).First }), "application/json");
            }
            catch (Exception ex) { return ApiError(ex); }
        }
        [HttpPost("SaveProject")]
        [Authorize(AuthenticationSchemes = "Bearer")]
        [RequestSizeLimit(3 * 1024 * 1024)]
        public async System.Threading.Tasks.Task<IActionResult> SaveProject([FromForm] ReactProjectSaveForm frm)
        {
            try
            {
                string adcode = User.FindFirst("ADCODE")?.Value ?? "";
                if (string.IsNullOrWhiteSpace(adcode)) return Unauthorized();
                var denied = ReactPermissionHelper.CheckMenu(this, frm.CPCODE, 20, true, out bool master);
                if (denied != null) return denied;
                if (!int.TryParse(frm.CPCODE, out int company) || company <= 0) return BadRequest(new { success = false, message = "Select a valid company." });
                if (!int.TryParse(frm.SRNO, out int projectId) || projectId < 0 ||
                    new[] { frm.PROJECT_CODE, frm.NAME, frm.MAUJA, frm.KHASARA, frm.TALUKA,
                    frm.DISTRICT, frm.PHN, frm.PLOTS_QTY, frm.BV, frm.CP_ACCOUNT_CODE }.Any(string.IsNullOrWhiteSpace))
                    return BadRequest(new { success = false, message = "Invalid project input." });
                if (!new[] { "Current", "Sold Out", "Hold Property", "Inactive" }.Contains(frm.TEMP_TYPE))
                    return BadRequest(new { success = false, message = "Invalid project status." });
                // For edits, confirm that the SRNO belongs to the selected company.
                string previousImage = "";
                if (projectId != 0)
                {
                    DataTable oldRows = repo.GetProjectBySrno(frm.SRNO);
                    if (oldRows == null || oldRows.Rows.Count == 0) return NotFound(new { success = false, message = "Project not found in selected company." });
                    if (Convert.ToString(oldRows.Rows[0]["CPCODE"]) != company.ToString()) return NotFound(new { success = false, message = "Project not found in selected company." });
                    if (oldRows.Columns.Contains("IMG")) previousImage = Convert.ToString(oldRows.Rows[0]["IMG"]) ?? "";
                }
                // Ensure the chosen bank belongs to the selected company.
                if (!repo.IsValidBank(frm.CPCODE, frm.CP_ACCOUNT_CODE, master)) return BadRequest(new { success = false, message = "Invalid bank for selected company." });
                DataTable check = repo.CheckProject(frm);
                if (check != null && check.Rows.Count > 0)
                    return BadRequest(new { success = false, message = Convert.ToString(check.Rows[0][0]) ?? "Project already exists." });
                var (imageName, savedFile, error) = await ProjectImageHelper.SaveAsync(frm.img1, previousImage, HttpContext.RequestServices.GetRequiredService<IWebHostEnvironment>());
                if (error != null) return BadRequest(new { success = false, message = error });
                int changed = repo.SaveProject(frm, imageName, adcode);
                if (changed <= 0)
                {
                    if (savedFile != null && System.IO.File.Exists(savedFile)) System.IO.File.Delete(savedFile);
                    HttpContext.RequestServices.GetRequiredService<ILogger<ReactWebAPIController>>().LogWarning("Project save failed: {Message}; Trace: {TraceId}", repo.Message, HttpContext.TraceIdentifier);
                    return BadRequest(new { success = false, message = "Project could not be saved.", backendMessage = HttpContext.RequestServices.GetRequiredService<IWebHostEnvironment>().IsDevelopment() ? repo.Message : null, traceId = HttpContext.TraceIdentifier });
                }
                return Ok(new { success = true, message = projectId == 0 ? "Project added successfully" : "Project updated successfully" });
            }
            catch (Exception ex) { return ApiError(ex); }
        }
        ///PROJECT UPDATE END/////////////////////

        [HttpGet("GetTransactionPageData")]
        [Authorize(AuthenticationSchemes = "Bearer")]
        public IActionResult GetTransactionPageData([FromQuery] string cpCode)
        {
            try
            {
                var denied = ReactPermissionHelper.CheckMenu(this, cpCode, 12, false, out _); if (denied != null) return denied;
                return Content(JsonConvert.SerializeObject(new { success = true, data = new { customers = JArray.FromObject(repo.GetTransactionCustomers(cpCode, "Customer")), executives = JArray.FromObject(repo.GetTransactionCustomers(cpCode, "Executive")), franchises = JArray.FromObject(repo.GetTransactionCustomers(cpCode, "Franchise")), payByBanks = JArray.FromObject(repo.GetPayByBanks()) } }), "application/json");
            } catch (Exception ex) { return ApiError(ex); }
        }
        [HttpGet("GetTransactionDetails")]
        [Authorize(AuthenticationSchemes = "Bearer")]
        public IActionResult GetTransactionDetails([FromQuery] string cpCode, [FromQuery] string type, [FromQuery] string code)
        {
            try
            {
                var denied = ReactPermissionHelper.CheckMenu(this, cpCode, 12, false, out _); if (denied != null) return denied;
                if (type == "Executive" || type == "Franchise") return Content(JsonConvert.SerializeObject(new { success = true, data = JArray.FromObject(repo.GetExecutiveTransactions(code, cpCode)) }), "application/json");
                var plot = JArray.FromObject(repo.GetTransactionPlotDetails(code)); var emi = JArray.FromObject(repo.GetTransactionEmi(code)); var transactions = JArray.FromObject(repo.GetCustomerTransactions(code));
                return Content(JsonConvert.SerializeObject(new { success = true, data = new { plot = plot, emi = emi, transactions = transactions } }), "application/json");
            } catch (Exception ex) { return ApiError(ex); }
        }
        [HttpPost("SaveTransaction")]
        [Authorize(AuthenticationSchemes = "Bearer")]
        public IActionResult SaveTransaction([FromForm] IFormCollection form)
        {
            try
            {
                string adcode = User.FindFirst("ADCODE")?.Value ?? ""; string cpCode = form["CPCODE"].ToString();
                var denied = ReactPermissionHelper.CheckMenu(this, cpCode, 12, true, out _); if (denied != null) return denied;
                string srno = form["SRNO"].ToString(); string receipt = form["RECEIPT_NO"].ToString();
                if (string.IsNullOrWhiteSpace(srno) || srno == "0") { var duplicate = repo.CheckReceiptNo(receipt); if (duplicate != null && duplicate.Rows.Count > 0) return BadRequest(new { success = false, message = "Receipt No-" + receipt + " already assigned to " + duplicate.Rows[0]["NAME"] + " for amount Rs." + duplicate.Rows[0]["AMT"] }); }
                int changed = repo.SaveTransaction(form, adcode); if (changed <= 0) return BadRequest(new { success = false, message = "Transaction could not be saved.", backendMessage = HttpContext.RequestServices.GetRequiredService<IWebHostEnvironment>().IsDevelopment() ? repo.Message : null });
                return Ok(new { success = true, message = srno == "0" ? "Transaction added successfully" : "Transaction updated successfully" });
            } catch (Exception ex) { return ApiError(ex); }
        }
        [HttpPost("DeleteTransaction")]
        [Authorize(AuthenticationSchemes = "Bearer")]
        public IActionResult DeleteTransaction([FromForm] string cpCode, [FromForm] string srno, [FromForm] string type)
        {
            try
            {
                var denied = ReactPermissionHelper.CheckMenu(this, cpCode, 12, false, out _, delete: true); if (denied != null) return denied;
                string adcode = User.FindFirst("ADCODE")?.Value ?? ""; int changed = repo.DeleteTransaction(srno, type, adcode); if (changed <= 0) return BadRequest(new { success = false, message = "Transaction could not be deleted." });
                return Ok(new { success = true, message = "Transaction deleted successfully" });
            } catch (Exception ex) { return ApiError(ex); }
        }

        [HttpGet("GetCustomerStatementPageData")]
        [Authorize(AuthenticationSchemes = "Bearer")]
        public IActionResult GetCustomerStatementPageData([FromQuery] string cpCode)
        {
            try
            {
                var denied = ReactPermissionHelper.CheckMenu(this, cpCode, 54, false, out _); if (denied != null) return denied;
                DataSet ds = repo.GetCustomerStatementMasters(cpCode); var projects = ds.Tables.Count > 1 ? JArray.FromObject(ds.Tables[1]) : new JArray(); var statuses = ds.Tables.Count > 0 ? JArray.FromObject(ds.Tables[0]) : new JArray();
                return Content(JsonConvert.SerializeObject(new { success = true, data = new { statuses, projects } }), "application/json");
            } catch (Exception ex) { return ApiError(ex); }
        }
        [HttpGet("GetCustomerStatement")]
        [Authorize(AuthenticationSchemes = "Bearer")]
        public IActionResult GetCustomerStatement([FromQuery] string cpCode, [FromQuery] string type = "0", [FromQuery] string projectCode = "0", [FromQuery] string srno = "0")
        {
            try
            {
                var denied = ReactPermissionHelper.CheckMenu(this, cpCode, 54, false, out _); if (denied != null) return denied;
                var rows = JArray.FromObject(repo.GetCustomerBalances(type, projectCode)); var details = JArray.FromObject(repo.GetPlotAllDetails(srno)); var transactions = JArray.FromObject(repo.GetCustomerTransactions(srno)); var followUps = JArray.FromObject(repo.GetFollowUps(srno));
                return Content(JsonConvert.SerializeObject(new { success = true, data = new { rows, details, transactions, followUps } }), "application/json");
            } catch (Exception ex) { return ApiError(ex); }
        }

        [HttpGet("GetFollowUpPageData")]
        [Authorize(AuthenticationSchemes = "Bearer")]
        public IActionResult GetFollowUpPageData([FromQuery] string cpCode)
        {
            try
            {
                var denied = ReactPermissionHelper.CheckMenu(this, cpCode, 55, false, out _); if (denied != null) return denied;
                DataSet ds = repo.GetCustomerStatementMasters(cpCode); var statuses = ds.Tables.Count > 0 ? JArray.FromObject(ds.Tables[0]) : new JArray(); var projects = ds.Tables.Count > 1 ? JArray.FromObject(ds.Tables[1]) : new JArray();
                return Content(JsonConvert.SerializeObject(new { success = true, data = new { statuses, projects } }), "application/json");
            } catch (Exception ex) { return ApiError(ex); }
        }
        [HttpGet("GetFollowUpRows")]
        [Authorize(AuthenticationSchemes = "Bearer")]
        public IActionResult GetFollowUpRows([FromQuery] string cpCode, [FromQuery] string type = "0", [FromQuery] string projectCode = "0", [FromQuery] string period = "Today")
        {
            try
            {
                var denied = ReactPermissionHelper.CheckMenu(this, cpCode, 55, false, out _); if (denied != null) return denied;
                var rows = JArray.FromObject(repo.GetFollowUpRows(type, projectCode, period)); return Content(JsonConvert.SerializeObject(new { success = true, data = rows }), "application/json");
            } catch (Exception ex) { return ApiError(ex); }
        }
        [HttpGet("GetFollowUpDetails")]
        [Authorize(AuthenticationSchemes = "Bearer")]
        public IActionResult GetFollowUpDetails([FromQuery] string cpCode, [FromQuery] string srno)
        {
            try
            {
                var denied = ReactPermissionHelper.CheckMenu(this, cpCode, 55, false, out _); if (denied != null) return denied;
                var details = JArray.FromObject(repo.GetPlotAllDetails(srno)); var transactions = JArray.FromObject(repo.GetCustomerTransactions(srno)); var followUps = JArray.FromObject(repo.GetFollowUps(srno));
                return Content(JsonConvert.SerializeObject(new { success = true, data = new { details, transactions, followUps } }), "application/json");
            } catch (Exception ex) { return ApiError(ex); }
        }
        [HttpPost("SaveFollowUp")]
        [Authorize(AuthenticationSchemes = "Bearer")]
        public IActionResult SaveFollowUp([FromForm] string cpCode, [FromForm] string srno, [FromForm] string remark, [FromForm] string date)
        {
            try
            {
                var denied = ReactPermissionHelper.CheckMenu(this, cpCode, 55, true, out _); if (denied != null) return denied;
                if (string.IsNullOrWhiteSpace(srno) || string.IsNullOrWhiteSpace(remark) || string.IsNullOrWhiteSpace(date)) return BadRequest(new { success = false, message = "Invalid follow-up input." });
                string adcode = User.FindFirst("ADCODE")?.Value ?? ""; int changed = repo.SaveFollowUp(srno, remark, DateTime.TryParse(date, out var d) ? d.ToString("yyyy-MM-dd") : date, adcode); if (changed <= 0) return BadRequest(new { success = false, message = "Follow-up could not be saved." });
                return Ok(new { success = true, message = "Remark updated successfully" });
            } catch (Exception ex) { return ApiError(ex); }
        }

        [HttpGet("GetExecutiveDetails")]
        [Authorize(AuthenticationSchemes = "Bearer")]
        public IActionResult GetExecutiveDetails([FromQuery] string cpCode)
        {
            try
            {
                var denied = ReactPermissionHelper.CheckMenu(this, cpCode, 10, false, out _);
                if (denied != null) return denied;
                DataTable executives = repo.GetExecutiveDetails();
                DataTable companyDetails = repo.GetCompanyDetails("0", cpCode);
                string companyName = companyDetails.Rows.Count > 0 && companyDetails.Columns.Contains("FULL_NAME")
                    ? Convert.ToString(companyDetails.Rows[0]["FULL_NAME"]) ?? string.Empty
                    : string.Empty;
                return Content(JsonConvert.SerializeObject(new
                {
                    success = true,
                    data = new
                    {
                        executives = JsonConvert.DeserializeObject<List<Dictionary<string, object>>>(DataTableToJSONWithJSONNet(executives)),
                        companyDetails = JsonConvert.DeserializeObject<List<Dictionary<string, object>>>(DataTableToJSONWithJSONNet(companyDetails)),
                        companyName,
                        companyAddress = companyDetails.Rows.Count > 0 && companyDetails.Columns.Contains("Address") ? Convert.ToString(companyDetails.Rows[0]["Address"]) ?? string.Empty : string.Empty,
                        companyLogo = companyDetails.Rows.Count > 0 && companyDetails.Columns.Contains("LOGO") ? Convert.ToString(companyDetails.Rows[0]["LOGO"]) ?? string.Empty : string.Empty,
                        companyCode = companyDetails.Rows.Count > 0 && companyDetails.Columns.Contains("CPCODE") ? Convert.ToString(companyDetails.Rows[0]["CPCODE"]) ?? cpCode : cpCode
                    }
                }), "application/json");
            }
            catch (Exception ex) { return ApiError(ex); }
        }

        [HttpGet("GetSaleAgentCommissionPageData")]
        [Authorize(AuthenticationSchemes = "Bearer")]
        public IActionResult GetSaleAgentCommissionPageData([FromQuery] string cpCode)
        {
            try { var denied = ReactPermissionHelper.CheckMenu(this, cpCode, 10, false, out _); if (denied != null) return denied; string adcode = User.FindFirst("ADCODE")?.Value ?? ""; return Ok(new { success = true, data = new { executives = JArray.FromObject(repo.GetExecutiveList("ALL_EXECUTIVE_LIST_WITH_STATIC")), companies = JArray.FromObject(repo.GetUserCompaniesDetails(adcode)) } }); }
            catch (Exception ex) { return ApiError(ex); }
        }
        [HttpGet("GetSaleAgentCommissionStatement")]
        [Authorize(AuthenticationSchemes = "Bearer")]
        public IActionResult GetSaleAgentCommissionStatement([FromQuery] string cpCode, [FromQuery] string memberCode, [FromQuery] string fdate, [FromQuery] string tdate)
        {
            try
            {
                var denied = ReactPermissionHelper.CheckMenu(this, cpCode, 10, false, out _);
                if (denied != null) return denied;
                if (string.IsNullOrWhiteSpace(memberCode) || memberCode == "0") return BadRequest(new { success = false, message = "Please select an executive." });
                DataSet ds = repo.GetExecutivePaymentStatement(fdate, tdate, memberCode, cpCode);
                if (ds.Tables.Count < 6) throw new InvalidOperationException("Executive payment report did not return all six expected result sets.");
                var tables = ds.Tables.Cast<DataTable>()
                    .Select(table => JsonConvert.DeserializeObject<List<Dictionary<string, object>>>(DataTableToJSONWithJSONNet(table)))
                    .ToArray();
                DataTable companyDetailsTable = repo.GetCompanyDetails("0", cpCode);
                var companyDetails = JsonConvert.DeserializeObject<List<Dictionary<string, object>>>(DataTableToJSONWithJSONNet(companyDetailsTable));
                string companyName = companyDetailsTable.Rows.Count > 0 && companyDetailsTable.Columns.Contains("FULL_NAME")
                    ? Convert.ToString(companyDetailsTable.Rows[0]["FULL_NAME"]) ?? string.Empty
                    : string.Empty;
                return Content(JsonConvert.SerializeObject(new
                {
                    success = true,
                    data = new { tables, companyDetails, companyName, companyAddress = companyDetailsTable.Rows.Count > 0 && companyDetailsTable.Columns.Contains("Address") ? Convert.ToString(companyDetailsTable.Rows[0]["Address"]) ?? string.Empty : string.Empty, companyLogo = companyDetailsTable.Rows.Count > 0 && companyDetailsTable.Columns.Contains("LOGO") ? Convert.ToString(companyDetailsTable.Rows[0]["LOGO"]) ?? string.Empty : string.Empty, companyCode = companyDetailsTable.Rows.Count > 0 && companyDetailsTable.Columns.Contains("CPCODE") ? Convert.ToString(companyDetailsTable.Rows[0]["CPCODE"]) ?? cpCode : cpCode }
                }), "application/json");
            }
            catch (Exception ex) { return ApiError(ex); }
        }
        [HttpGet("GetSaleAgentCommission2PageData")]
        [Authorize(AuthenticationSchemes = "Bearer")]
        public IActionResult GetSaleAgentCommission2PageData([FromQuery] string cpCode)
        {
            try { var denied = ReactPermissionHelper.CheckMenu(this, cpCode, 25, false, out _); if (denied != null) return denied; string adcode = User.FindFirst("ADCODE")?.Value ?? ""; return Ok(new { success = true, data = new { executives = JArray.FromObject(repo.GetExecutiveList("ALL_EXECUTIVE_LIST")), companies = JArray.FromObject(repo.GetUserCompaniesDetails(adcode)) } }); }
            catch (Exception ex) { return ApiError(ex); }
        }
        [HttpGet("GetSaleAgentCommission2Details")]
        [Authorize(AuthenticationSchemes = "Bearer")]
        public IActionResult GetSaleAgentCommission2Details([FromQuery] string cpCode, [FromQuery] string memberCode)
        {
            try { var denied = ReactPermissionHelper.CheckMenu(this, cpCode, 25, false, out _); if (denied != null) return denied; if (string.IsNullOrWhiteSpace(memberCode) || memberCode == "0") return BadRequest(new { success = false, message = "Please select an executive." }); DataTable companyDetailsTable = repo.GetCompanyDetails("0", cpCode); return Ok(new { success = true, data = new { details = JArray.FromObject(repo.GetExecutivePlotCommission(memberCode, cpCode)), executiveDetails = JArray.FromObject(repo.GetExecutiveDetailsByCode(memberCode)), companyDetails = JArray.FromObject(companyDetailsTable), companyName = companyDetailsTable.Rows.Count > 0 && companyDetailsTable.Columns.Contains("FULL_NAME") ? Convert.ToString(companyDetailsTable.Rows[0]["FULL_NAME"]) ?? string.Empty : string.Empty, companyAddress = companyDetailsTable.Rows.Count > 0 && companyDetailsTable.Columns.Contains("Address") ? Convert.ToString(companyDetailsTable.Rows[0]["Address"]) ?? string.Empty : string.Empty, companyLogo = companyDetailsTable.Rows.Count > 0 && companyDetailsTable.Columns.Contains("LOGO") ? Convert.ToString(companyDetailsTable.Rows[0]["LOGO"]) ?? string.Empty : string.Empty, companyCode = companyDetailsTable.Rows.Count > 0 && companyDetailsTable.Columns.Contains("CPCODE") ? Convert.ToString(companyDetailsTable.Rows[0]["CPCODE"]) ?? cpCode : cpCode } }); }
            catch (Exception ex) { return ApiError(ex); }
        }
        [HttpGet("GetExecutiveCommissionStatement")]
        [Authorize(AuthenticationSchemes = "Bearer")]
        public IActionResult GetExecutiveCommissionStatement([FromQuery] string cpCode, [FromQuery] string fdate, [FromQuery] string tdate)
        {
            try { var denied = ReactPermissionHelper.CheckMenu(this, cpCode, 5, false, out _); if (denied != null) return denied; DataTable rows = repo.GetExecutiveCommissionStatement(fdate, tdate, cpCode); DataTable companyDetailsTable = repo.GetCompanyDetails("0", cpCode); return Ok(new { success = true, data = new { rows = JArray.FromObject(rows), columns = rows.Columns.Cast<DataColumn>().Select(column => column.ColumnName).ToArray(), companyDetails = JArray.FromObject(companyDetailsTable), companyName = companyDetailsTable.Rows.Count > 0 && companyDetailsTable.Columns.Contains("FULL_NAME") ? Convert.ToString(companyDetailsTable.Rows[0]["FULL_NAME"]) ?? string.Empty : string.Empty, companyAddress = companyDetailsTable.Rows.Count > 0 && companyDetailsTable.Columns.Contains("Address") ? Convert.ToString(companyDetailsTable.Rows[0]["Address"]) ?? string.Empty : string.Empty, companyLogo = companyDetailsTable.Rows.Count > 0 && companyDetailsTable.Columns.Contains("LOGO") ? Convert.ToString(companyDetailsTable.Rows[0]["LOGO"]) ?? string.Empty : string.Empty, companyCode = companyDetailsTable.Rows.Count > 0 && companyDetailsTable.Columns.Contains("CPCODE") ? Convert.ToString(companyDetailsTable.Rows[0]["CPCODE"]) ?? cpCode : cpCode } }); }
            catch (Exception ex) { return ApiError(ex); }
        }
        [HttpGet("GetExecutiveAdvancePageData")]
        [Authorize(AuthenticationSchemes = "Bearer")]
        public IActionResult GetExecutiveAdvancePageData([FromQuery] string cpCode)
        {
            try { var denied = ReactPermissionHelper.CheckMenu(this, cpCode, 62, false, out _); if (denied != null) return denied; return Ok(new { success = true, data = new { executives = JArray.FromObject(repo.GetExecutiveList("ALL_EXECUTIVE_LIST_WITH_STATIC")) } }); }
            catch (Exception ex) { return ApiError(ex); }
        }
        [HttpGet("GetExecutiveAdvanceReport")]
        [Authorize(AuthenticationSchemes = "Bearer")]
        public IActionResult GetExecutiveAdvanceReport([FromQuery] string cpCode, [FromQuery] string fdate, [FromQuery] string tdate, [FromQuery] string memberCode = "0")
        {
            try { var denied = ReactPermissionHelper.CheckMenu(this, cpCode, 62, false, out _); if (denied != null) return denied; return Ok(new { success = true, data = JArray.FromObject(repo.GetExecutiveAdvanceReport(fdate, tdate, memberCode, cpCode)) }); }
            catch (Exception ex) { return ApiError(ex); }
        }

        [HttpGet("GetCollectionPageData")]
        [Authorize(AuthenticationSchemes = "Bearer")]
        public IActionResult GetCollectionPageData([FromQuery] string cpCode)
        {
            try
            {
                var denied = ReactPermissionHelper.CheckMenu(this, cpCode, 3, false, out _); if (denied != null) return denied;
                DataSet ds = repo.GetCollectionPageData(cpCode); var tables = ds.Tables.Cast<DataTable>().Select(JArray.FromObject).ToArray();
                return Content(JsonConvert.SerializeObject(new { success = true, data = new { tables } }), "application/json");
            } catch (Exception ex) { return ApiError(ex); }
        }
        [HttpGet("GetCollectionStatement")]
        [Authorize(AuthenticationSchemes = "Bearer")]
        public IActionResult GetCollectionStatement([FromQuery] string cpCode, [FromQuery] string fdate, [FromQuery] string tdate, [FromQuery] string projectCode = "0", [FromQuery] string branchCode = "0", [FromQuery] string adcode = "0", [FromQuery] string type = "ALL", [FromQuery] string chainType = "ALL", [FromQuery] string companyCode = "0")
        {
            try
            {
                var denied = ReactPermissionHelper.CheckMenu(this, cpCode, 3, false, out _); if (denied != null) return denied;
                DataSet ds = repo.GetCollectionStatement(fdate, tdate, projectCode, branchCode, adcode, companyCode, type, chainType); var tables = ds.Tables.Cast<DataTable>().Select(JArray.FromObject).ToArray();
                DataTable companyDetails = repo.GetCollectionCompanyDetails(projectCode, companyCode);
                return Content(JsonConvert.SerializeObject(new { success = true, data = new { tables, companyDetails = JArray.FromObject(companyDetails), companyAddress = GlobalVariable.SAddress } }), "application/json");
            } catch (Exception ex) { return ApiError(ex); }
        }
        [HttpGet("GetPaymentReceipt")]
        [Authorize(AuthenticationSchemes = "Bearer")]
        public IActionResult GetPaymentReceipt([FromQuery] string cpCode, [FromQuery] string srno)
        {
            try
            {
                IActionResult? denied = null;
                bool allowed = false;
                foreach (int menuId in new[] { 54, 12, 3, 55 })
                {
                    denied = ReactPermissionHelper.CheckMenu(this, cpCode, menuId, false, out _);
                    if (denied == null) { allowed = true; break; }
                }
                if (!allowed) return denied!;
                var receipt = JArray.FromObject(repo.GetReceipt(srno)); return Content(JsonConvert.SerializeObject(new { success = true, data = receipt }), "application/json");
            } catch (Exception ex) { return ApiError(ex); }
        }
    }
}
