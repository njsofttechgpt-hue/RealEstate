using System;
using System.Collections.Generic;
using System.Data;
using System.Linq;
using Microsoft.AspNetCore.Http;
using SACCHIDANAND_ADMIN_Core.CommonFunction;
using SACCHIDANAND_ADMIN_Core.Models;
namespace SACCHIDANAND_ADMIN_Core.Repositories;
public class ReactWebAPIRepository
{
    private readonly DAL dal = new DAL();
    private string message = string.Empty;
    public string Message => message;
    // Matched to the supplied MVC ReportController and Dashboard view. 
    public DataTable Login(string username, string mpwd, string ipaddress)
    {
        dal.ClearParameters();
        dal.AddParameter("@USERNAME", username, "IN");
        dal.AddParameter("@MPWD", mpwd, "IN");
        dal.AddParameter("@IP", ipaddress, "IN");
        dal.AddParameter("@TTYPE", "ADMIN", "IN");
        dal.AddParameter("@MODE", "LOGINCHECK", "IN");
        return dal.GetTable("_ADMINLOGIN", ref message);
    }
    public DataTable GetUserCompaniesDetails(string adcode)
    {
        dal.ClearParameters();
        dal.AddParameter("@MODE", "GET_USER_COMPANIES_DETAILS", "IN");
        dal.AddParameter("@ADCODE", adcode, "IN");
        return dal.GetTable("_MENU_MASTER_NEW", ref message);
    }
    public Dictionary<string, List<MenuItem>> GetCompanyMenus(string adcode)
    {
        DataTable companies = GetUserCompaniesDetails(adcode);
        if (companies == null || !companies.Columns.Contains("CPCODE")) throw new InvalidOperationException("Company list did not return CPCODE.");
        var companyMenus = new Dictionary<string, List<MenuItem>>();
        foreach (DataRow row in companies.Rows)
        {
            if (!int.TryParse(Convert.ToString(row["CPCODE"]), out int company) || company < 0) continue;
            string key = company.ToString();
            if (!companyMenus.ContainsKey(key)) companyMenus[key] = GlobalVariable.GetMenuData("React", adcode, key);
        }
        return companyMenus;
    }
    public DataTable GetDashboardProjects(string cpCode)
    {
        dal.ClearParameters();
        dal.AddParameter("@CPCODE", cpCode, "IN");
        dal.AddParameter("@MODE", "ACTIVE_PROJECT_DETAILS", "IN");
        return dal.GetTable("_PROJECT_MASTER", ref message);
    }
    public DataTable GetDashboardExecutives()
    {
        dal.ClearParameters();
        dal.AddParameter("@MODE", "ALL_EXECUTIVE_LIST", "IN");
        return dal.GetTable("_REPORTS", ref message);
    }
    public DataTable GetExecutiveList(string mode)
    {
        dal.ClearParameters(); dal.AddParameter("@MODE", mode, "IN");
        return dal.GetTable("_REPORTS", ref message);
    }
    public DataTable GetExecutiveDetails()
    {
        dal.ClearParameters(); dal.AddParameter("@MODE", "ALL_EXECUTIVE_LIST_WITH_STATIC", "IN");
        return dal.GetTable("_REPORTS", ref message);
    }
    public DataTable GetExecutiveDetailsByCode(string memberCode)
    {
        dal.ClearParameters(); dal.AddParameter("@MEMB_CODE", memberCode, "IN"); dal.AddParameter("@MODE", "EXECTIVE_DETAILS_BY_CODE", "IN");
        return dal.GetTable("_REPORTS", ref message);
    }
    public DataTable GetExecutiveCompanyDetails(string projectCode, string companyCode)
    {
        dal.ClearParameters(); dal.AddParameter("@PROJECT_CODE", projectCode, "IN"); dal.AddParameter("@CPCODE", companyCode, "IN"); dal.AddParameter("@MODE", "COMPANY_NAMELOGO", "IN");
        return dal.GetTable("_PROJECT_MASTER", ref message);
    }
    public DataSet GetExecutivePaymentStatement(string fdate, string tdate, string memberCode, string companyCode)
    {
        dal.ClearParameters(); dal.AddParameter("@FDATE", fdate, "IN"); dal.AddParameter("@TDATE", tdate, "IN"); dal.AddParameter("@MEMB_CODE", memberCode, "IN"); dal.AddParameter("@CPCODE", companyCode, "IN"); dal.AddParameter("@MODE", "EXECTIVE_CUSTOMER_PAYMENT_DETAILS", "IN");
        return dal.GetDataSet("_COLLECTION_STATEMENT", ref message);
    }
    public DataTable GetExecutivePlotCommission(string memberCode, string companyCode)
    {
        dal.ClearParameters(); dal.AddParameter("@MEMB_CODE", memberCode, "IN"); dal.AddParameter("@CPCODE", companyCode, "IN"); dal.AddParameter("@MODE", "EXECTIVE_CUSTOMER_COMMISSION_DETAILS", "IN");
        return dal.GetTable("_REPORTS", ref message);
    }
    public DataTable GetExecutiveCommissionStatement(string fdate, string tdate, string companyCode)
    {
        dal.ClearParameters(); dal.AddParameter("@FDATE", fdate, "IN"); dal.AddParameter("@TDATE", tdate, "IN"); dal.AddParameter("@CPCODE", companyCode, "IN"); dal.AddParameter("@MODE", "EXECTIVE_COMMISSION_STATEMENT", "IN");
        return dal.GetTable("_COLLECTION_STATEMENT", ref message);
    }
    public DataTable GetExecutiveAdvanceReport(string fdate, string tdate, string memberCode, string companyCode)
    {
        dal.ClearParameters(); dal.AddParameter("@MODE", "ADVANCE_REPORT", "IN"); dal.AddParameter("@FDATE", fdate, "IN"); dal.AddParameter("@TDATE", tdate, "IN"); dal.AddParameter("@MEMB_CODE", memberCode, "IN"); dal.AddParameter("@CPCODE", companyCode, "IN");
        return dal.GetTable("_REPORTS", ref message);
    }
    public object GetDashboardData(string cpCode, string projectCode, string executiveCode, string period)
    {
        dal.ClearParameters();
        dal.AddParameter("@CPCODE", cpCode, "IN");
        dal.AddParameter("@PROJECT_CODE", projectCode, "IN");
        dal.AddParameter("@MEMB_CODE", executiveCode, "IN");
        dal.AddParameter("@TYPE", period, "IN");
        dal.AddParameter("@MODE", "COLUMN_CHART", "IN");
        DataSet business = dal.GetDataSet("_CHART_DETAILS", ref message);
        if (business == null || business.Tables.Count < 2) throw new InvalidOperationException("COLUMN_CHART must return two tables.");
        var details = business.Tables[1].AsEnumerable().ToArray();
        var series = business.Tables[0].AsEnumerable().Select(row => new {
            name = Convert.ToString(row["NAME"]) ?? "",
            data = details.Where(d => Convert.ToString(d["NAME"]) == Convert.ToString(row["NAME"])).Select(d => d["AMT"] == DBNull.Value ? 0m : Convert.ToDecimal(d["AMT"])).ToArray()
        }).ToArray();
        var months = details.Select(d => Convert.ToString(d["MONTH_NAME"]) ?? "").Distinct().ToArray();
        dal.ClearParameters();
        dal.AddParameter("@CPCODE", cpCode, "IN");
        dal.AddParameter("@PROJECT_CODE", projectCode, "IN");
        dal.AddParameter("@MEMB_CODE", executiveCode, "IN");
        dal.AddParameter("@MODE", "PLOTS_PIA_CHART", "IN");
        DataSet plots = dal.GetDataSet("_CHART_DETAILS", ref message);
        if (plots == null || plots.Tables.Count == 0) throw new InvalidOperationException("PLOTS_PIA_CHART must return a table.");
        var plotRows = plots.Tables[0].AsEnumerable().ToArray();
        return new { business = new { ChartData = series, Months = months }, plots = new {
            qtyData = plotRows.Select(r => r["PLOTS"] == DBNull.Value ? 0 : Convert.ToInt32(r["PLOTS"])).ToArray(),
            Type = plotRows.Select(r => Convert.ToString(r["TTYPE"]) ?? "").ToArray()
        }};
    }
    public DataTable GetBranches()
    {
        dal.ClearParameters();
        dal.AddParameter("@MODE", "GET_ALL_BRANCH", "IN");
        return dal.GetTable("_PROJECT_MASTER", ref message);
    }
    public DataTable GetBanks(string cpCode, bool master)
    {
        dal.ClearParameters();
        dal.AddParameter("@MODE", "ACTIVE_BANK_LIST", "IN");
        DataTable banks = dal.GetTable("_COMPANY_ACCOUNT_MASTER", ref message);
        // Company isolation: non-master users must not receive unscoped bank rows.
        if (banks.Columns.Contains("CPCODE"))
        {
            banks.DefaultView.RowFilter = "Convert([CPCODE], 'System.String') = '" + int.Parse(cpCode) + "'";
            return banks.DefaultView.ToTable();
        }
        if (!master && banks.Rows.Count > 0) throw new InvalidOperationException("ACTIVE_BANK_LIST must return CPCODE for company-scoped users.");
        return banks;
    }
    public string GetNextProjectCode()
    {
        dal.ClearParameters();
        dal.AddParameter("@MODE", "MAX_PROJECT_VALUE", "IN");
        return Convert.ToString(dal.ExecuteScaler("_PROJECT_MASTER", ref message)) ?? "";
    }
    public DataTable GetProjectDetails(string cpCode)
    {
        dal.ClearParameters();
        dal.AddParameter("@MODE", "ALL_PROJECT_DETAILS", "IN");
        dal.AddParameter("@CPCODE", cpCode, "IN");
        DataTable dt = dal.GetTable("_PROJECT_MASTER", ref message);
        if (dt.Rows.Count > 0 && !dt.Columns.Contains("CPCODE")) throw new InvalidOperationException("Project list must return CPCODE to verify company scope.");
        if (dt.Columns.Contains("CPCODE"))
        {
            dt.DefaultView.RowFilter = "Convert([CPCODE], 'System.String') = '" + int.Parse(cpCode) + "'";
            return dt.DefaultView.ToTable();
        }
        return dt;
    }
    public DataTable GetProjectBySrno(string srno)
    {
        dal.ClearParameters();
        dal.AddParameter("@SRNO", srno, "IN");
        dal.AddParameter("@MODE", "PROJECT_BYSRNO_CODE", "IN");
        DataTable dt = dal.GetTable("_PROJECT_MASTER", ref message);
        if (dt != null && dt.Rows.Count > 0 && !dt.Columns.Contains("CPCODE")) throw new InvalidOperationException("PROJECT_BYSRNO_CODE must return CPCODE.");
        return dt;
    }
    public bool IsValidBank(string cpCode, string accountCode, bool master)
    {
        DataTable banks = GetBanks(cpCode, master);
        return banks.Columns.Contains("SRNO") && banks.AsEnumerable().Any(r => string.Equals(Convert.ToString(r["SRNO"]), accountCode, StringComparison.OrdinalIgnoreCase));
    }
    public DataTable CheckProject(ReactProjectSaveForm frm)
    {
        // Preserve the original CHECK_PROJECT mode.
        dal.ClearParameters();
        dal.AddParameter("@MODE", "CHECK_PROJECT", "IN");
        dal.AddParameter("@SRNO", frm.SRNO, "IN");
        dal.AddParameter("@PROJECT_CODE", frm.PROJECT_CODE, "IN");
        dal.AddParameter("@NAME", frm.NAME, "IN");
        return dal.GetTable("_PROJECT_MASTER", ref message);
    }
    public int SaveProject(ReactProjectSaveForm frm, string imageName, string adcode)
    {
        // Same UPDATE_PROJECT_DETAILS parameter names as the supplied MVC action.
        dal.ClearParameters();
        dal.AddParameter("@MODE", "UPDATE_PROJECT_DETAILS", "IN");
        dal.AddParameter("@OUTPUT", "", "OUT");
        dal.AddParameter("@CP_ACCOUNT_CODE", frm.CP_ACCOUNT_CODE, "IN");
        dal.AddParameter("@CPCODE", frm.CPCODE, "IN");
        dal.AddParameter("@IMG", imageName, "IN");
        dal.AddParameter("@SRNO", frm.SRNO, "IN");
        dal.AddParameter("@PROJECT_CODE", frm.PROJECT_CODE, "IN");
        dal.AddParameter("@NAME", frm.NAME, "IN");
        dal.AddParameter("@MAUJA", frm.MAUJA, "IN");
        dal.AddParameter("@KHASARA", frm.KHASARA, "IN");
        dal.AddParameter("@TALUKA", frm.TALUKA, "IN");
        dal.AddParameter("@DISTRICT", frm.DISTRICT, "IN");
        dal.AddParameter("@PHN", frm.PHN, "IN");
        dal.AddParameter("@PLOTS_QTY", frm.PLOTS_QTY, "IN");
        dal.AddParameter("@BV", frm.BV, "IN");
        dal.AddParameter("@RERA_NO", frm.RERA_NO, "IN");
        dal.AddParameter("@TEMP_TYPE", frm.TEMP_TYPE, "IN");
        dal.AddParameter("@REMARK", frm.REMARK, "IN");
        dal.AddParameter("@ADCODE", adcode, "IN");
        return dal.ExecuteNonQuery("_PROJECT_MASTER", ref message);
    }

    public DataTable GetTransactionCustomers(string cpCode, string type)
    {
        dal.ClearParameters(); dal.AddParameter("@CPCODE", cpCode, "IN"); dal.AddParameter("@TTYPE", type, "IN"); dal.AddParameter("@MODE", "PLOT_CUSTOMER_OR_EXECTIVE", "IN");
        return dal.GetTable("_SALE_ORDER_CUSTOMER", ref message);
    }
    public DataTable GetTransactionPlotDetails(string srno)
    {
        dal.ClearParameters(); dal.AddParameter("@SRNO", srno, "IN"); dal.AddParameter("@MODE", "CUSTOMER_TRANS_PLOT_COMMS_DTL", "IN");
        return dal.GetTable("_SALE_ORDER_CUSTOMER", ref message);
    }
    public DataTable GetTransactionEmi(string srno)
    {
        dal.ClearParameters(); dal.AddParameter("@SRNO", srno, "IN"); dal.AddParameter("@MODE", "PLOT_CUST_EMI_COST_DETAILS", "IN");
        return dal.GetTable("_SALE_ORDER_CUSTOMER", ref message);
    }
    public DataTable GetCustomerTransactions(string srno)
    {
        dal.ClearParameters(); dal.AddParameter("@SRNO", srno, "IN"); dal.AddParameter("@MODE", "TRANSACTION_AGAINST_PLOT", "IN");
        return dal.GetTable("_SALE_ORDER_CUSTOMER", ref message);
    }
    public DataTable GetExecutiveTransactions(string code, string cpCode)
    {
        dal.ClearParameters(); dal.AddParameter("@CPCODE", cpCode, "IN"); dal.AddParameter("@MEMB_CODE", code, "IN"); dal.AddParameter("@MODE", "EXECTIVE_ADVANCE_TRANSACTION", "IN");
        return dal.GetTable("_SALE_ORDER_CUSTOMER", ref message);
    }
    public DataTable GetPayByBanks()
    {
        dal.ClearParameters(); dal.AddParameter("@MODE", "PAY_BY_DISTINCT", "IN");
        return dal.GetTable("_SALE_ORDER_CUSTOMER", ref message);
    }
    public DataTable CheckReceiptNo(string receiptNo)
    {
        dal.ClearParameters(); dal.AddParameter("@RECEIPT_NO", receiptNo, "IN"); dal.AddParameter("@MODE", "CHECK_RECEIPT_NO", "IN");
        return dal.GetTable("_SALE_ORDER_CUSTOMER", ref message);
    }
    public int SaveTransaction(IFormCollection form, string adcode)
    {
        dal.ClearParameters(); dal.AddParameter("@MODE", "UPDATE_TRANSACION_ENTRY", "IN"); dal.AddParameter("@OUTPUT", "", "OUT");
        dal.AddParameter("@SRNO", form["SRNO"].ToString(), "IN"); dal.AddParameter("@NEWTYPE", form["CUST_EXECTIVE"].ToString(), "IN"); dal.AddParameter("@TTYPE", form["TRANSACTION_TYPE"].ToString(), "IN");
        dal.AddParameter("@PLOT_SRNO", form["PLOT_SRNO"].ToString(), "IN"); dal.AddParameter("@TSRNO", form["SOLD_SRNO"].ToString(), "IN"); dal.AddParameter("@CUST_CODE", form["CUST_CODE"].ToString(), "IN");
        dal.AddParameter("@PAY_BY", form["PAY_BY"].ToString(), "IN"); dal.AddParameter("@BOOKING_DATE", form["TRAN_DATE"].ToString(), "IN"); dal.AddParameter("@CHQ_BANK", form["CHQ_BANK"].ToString(), "IN");
        dal.AddParameter("@CHEQUE_DATE", form["CHEQUE_DATE"].ToString(), "IN"); dal.AddParameter("@UTR_NO", form["UTR_NO"].ToString(), "IN"); dal.AddParameter("@RECEIPT_NO", form["RECEIPT_NO"].ToString(), "IN");
        dal.AddParameter("@AMOUNT", form["PAY_AMOUNT"].ToString(), "IN"); dal.AddParameter("@REMARK", form["REMARK"].ToString(), "IN"); dal.AddParameter("@CPCODE", form["CPCODE"].ToString(), "IN");
        dal.AddParameter("@RET_NO", 0, "OUT"); dal.AddParameter("@ADCODE", adcode, "IN");
        return dal.ExecuteNonQuery("_SALE_ORDER_CUSTOMER", ref message);
    }
    public int DeleteTransaction(string srno, string type, string adcode)
    {
        dal.ClearParameters(); dal.AddParameter("@MODE", "DELETE_TRANSACION_ENTRY", "IN"); dal.AddParameter("@OUTPUT", "", "OUT"); dal.AddParameter("@SRNO", srno, "IN"); dal.AddParameter("@TTYPE", type, "IN"); dal.AddParameter("@ADCODE", adcode, "IN");
        return dal.ExecuteNonQuery("_SALE_ORDER_CUSTOMER", ref message);
    }

    public DataSet GetCustomerStatementMasters(string cpCode)
    {
        dal.ClearParameters(); dal.AddParameter("@CPCODE", cpCode, "IN"); dal.AddParameter("@MODE", "CUST_PURCHASE_STATUS_MASTER", "IN");
        return dal.GetDataSet("_CUSTOMER_STATEMENT", ref message);
    }
    public DataTable GetCustomerBalances(string type, string projectCode)
    {
        dal.ClearParameters(); dal.AddParameter("@SRNO", type, "IN"); dal.AddParameter("@PROJECT_SRNO", projectCode, "IN"); dal.AddParameter("@MODE", "ALL_CUSTOMER_BALANCE_STATUS", "IN");
        return dal.GetTable("_CUSTOMER_STATEMENT", ref message);
    }
    public DataTable GetPlotAllDetails(string srno)
    {
        dal.ClearParameters(); dal.AddParameter("@SRNO", srno, "IN"); dal.AddParameter("@MODE", "CUST_TRANSACTION_PLOT_ALL_DETAILS", "IN");
        return dal.GetTable("_CUSTOMER_STATEMENT", ref message);
    }
    public DataTable GetFollowUps(string srno)
    {
        dal.ClearParameters(); dal.AddParameter("@SRNO", srno, "IN"); dal.AddParameter("@MODE", "GET_FOLLOW_UP_DETAILS", "IN");
        return dal.GetTable("_CUSTOMER_STATEMENT", ref message);
    }
    public DataTable GetFollowUpRows(string purchaseCode, string projectCode, string type)
    {
        dal.ClearParameters(); dal.AddParameter("@PURCHASE_CODE", purchaseCode, "IN"); dal.AddParameter("@PROJECT_SRNO", projectCode, "IN"); dal.AddParameter("@TTYPE", type, "IN"); dal.AddParameter("@MODE", "FOLLOW_UP_DETAILS", "IN");
        return dal.GetTable("_FOLLOW_UP", ref message);
    }
    public int SaveFollowUp(string srno, string remark, string date, string adcode)
    {
        dal.ClearParameters(); dal.AddParameter("@SRNO", srno, "IN"); dal.AddParameter("@REMARK", remark, "IN"); dal.AddParameter("@TDATE", date, "IN"); dal.AddParameter("@ADCODE", adcode, "IN"); dal.AddParameter("@MODE", "UPDATE_FOLLOW_UP", "IN");
        return dal.ExecuteNonQuery("_CUSTOMER_STATEMENT", ref message);
    }

    public DataSet GetCollectionPageData(string cpCode)
    {
        dal.ClearParameters(); dal.AddParameter("@CPCODE", cpCode, "IN"); dal.AddParameter("@MODE", "DETAILS_PROJECT_BRANCH_AGENT", "IN");
        return dal.GetDataSet("_COLLECTION_STATEMENT", ref message);
    }
    public DataSet GetCollectionStatement(string fdate, string tdate, string projectCode, string branchCode, string adcode, string companyCode, string type, string chainType)
    {
        dal.ClearParameters(); dal.AddParameter("@TTYPE", type, "IN"); dal.AddParameter("@FDATE", fdate, "IN"); dal.AddParameter("@TDATE", tdate, "IN"); dal.AddParameter("@PROJECT_CODE", projectCode, "IN"); dal.AddParameter("@BRANCH_CODE", branchCode, "IN"); dal.AddParameter("@CPCODE", companyCode, "IN");
        dal.AddParameter("@ADCODE", adcode, "IN"); dal.AddParameter("@CHAIN_TTYPE", chainType, "IN"); dal.AddParameter("@MODE", "DAILY_COLLECTION_STATEMENT", "IN");
        return dal.GetDataSet("_COLLECTION_STATEMENT", ref message);
    }
    public DataTable GetCollectionCompanyDetails(string projectCode, string companyCode)
    {
        dal.ClearParameters(); dal.AddParameter("@PROJECT_CODE", projectCode, "IN"); dal.AddParameter("@CPCODE", companyCode, "IN"); dal.AddParameter("@MODE", "COMPANY_NAMELOGO", "IN");
        return dal.GetTable("_PROJECT_MASTER", ref message);
    }
    public DataTable GetReceipt(string srno)
    {
        dal.ClearParameters(); dal.AddParameter("@SRNO", srno, "IN"); dal.AddParameter("@MODE", "RECEIPT_DATA", "IN");
        return dal.GetTable("_SALE_ORDER_CUSTOMER", ref message);
    }
}
