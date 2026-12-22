using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Caching.Memory;
using SACCHIDANAND_ADMIN_Core.Models;
using SACCHIDANAND_ADMIN_Core.CommonFunction;
namespace SACCHIDANAND_ADMIN_Core.Helpers;
public static class ReactPermissionHelper
{
    // Login-time permissions, stored server-side and bound to the authenticated JWT.
    private static readonly MemoryCache LoginPermissions = new(new MemoryCacheOptions { SizeLimit = 2000 });
    private sealed record LoginAccess(string Adcode, Dictionary<string, List<MenuItem>> CompanyMenus);
    private static string TokenKey(string token) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));
    public static void Save(string token, string adcode, Dictionary<string, List<MenuItem>> companyMenus, DateTime expiresUtc)
    {
        LoginPermissions.Set(TokenKey(token), new LoginAccess(adcode, companyMenus), new MemoryCacheEntryOptions { AbsoluteExpiration = new DateTimeOffset(expiresUtc), Size = 1 });
    }
    public static IActionResult? Check(ControllerBase controller, string cpCode, string page, bool edit, out bool master)
    {
        master = false;
        string adcode = controller.User.FindFirst("ADCODE")?.Value ?? "";
        string header = controller.Request.Headers.Authorization.ToString();
        if (controller.User.Identity?.IsAuthenticated != true || string.IsNullOrWhiteSpace(adcode) || !header.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase) || !LoginPermissions.TryGetValue(TokenKey(header.Substring(7).Trim()), out LoginAccess? access) || access == null || access.Adcode != adcode)
            return controller.Unauthorized(new { success = false, message = "Login expired. Please login again." });
        master = adcode == "0" || adcode == "0000" || adcode == "10000";
        if (!int.TryParse(cpCode, out int company) || company <= 0) return controller.BadRequest(new { success = false, message = "Select a valid company." });
        if (!access.CompanyMenus.TryGetValue(company.ToString(), out var menu)) return controller.Forbid("Bearer");
        bool Allowed(string? name, string? view, string? canEdit) => string.Equals(name, page, StringComparison.OrdinalIgnoreCase) && view == "Y" && (!edit || canEdit == "Y");
        bool allowed = menu.Any(m => Allowed(m.Page, m.CanView, m.CanEdit) || (m.SubmenuItems?.Any(x => Allowed(x.Page, x.CanView, x.CanEdit)) ?? false));
        return allowed ? null : controller.Forbid("Bearer");
    }
    public static IActionResult? CheckMenu(ControllerBase controller, string cpCode, int menuId, bool edit, out bool master, bool delete = false)
    {
        master = false;
        string adcode = controller.User.FindFirst("ADCODE")?.Value ?? "";
        string header = controller.Request.Headers.Authorization.ToString();
        if (controller.User.Identity?.IsAuthenticated != true || !header.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase) || !LoginPermissions.TryGetValue(TokenKey(header.Substring(7).Trim()), out LoginAccess? access) || access == null || access.Adcode != adcode)
            return controller.Unauthorized(new { success = false, message = "Login expired. Please login again." });
        master = adcode == "0" || adcode == "0000" || adcode == "10000";
        if (!int.TryParse(cpCode, out int company) || company < 0 || company == 0 && (menuId == 20 || edit && menuId != 12 && menuId != 55))
            return controller.BadRequest(new { success = false, message = "Select a specific company." });
        if (!access.CompanyMenus.TryGetValue(company.ToString(), out var menu)) return controller.Forbid("Bearer");
        bool Allowed(int id, string? view, string? canEdit, string? canDelete) => id == menuId && view == "Y" && (!edit || canEdit == "Y") && (!delete || canDelete == "Y");
        return menu.Any(m => Allowed(m.Id, m.CanView, m.CanEdit, m.CanDelete) || (m.SubmenuItems?.Any(x => Allowed(x.Id, x.CanView, x.CanEdit, x.CanDelete)) ?? false)) ? null : controller.Forbid("Bearer");
    }
}
