const field = (item, key) => item?.[key] ?? item?.[key[0].toUpperCase() + key.slice(1)] ??
  (key === 'page' ? item?.reactPageName ?? item?.ReactPageName ?? item?.REACT_PAGE_NAME : undefined)
const yes = value => String(value ?? '').toUpperCase() === 'Y'
const normalizePage = value => String(value ?? '').trim().replace(/^\/+|\/+$/g, '').toLowerCase()
export const getMenuPage = item => normalizePage(field(item, 'page'))
export const getMenuChildren = item => field(item, 'submenuItems') ?? []
export function getCompanyMenu(login, cpCode) {
  const menus = field(login, 'companyMenus')
  const selected = String(cpCode ?? field(login, 'defaultCompanyCode') ?? '')
  if (menus) return Array.isArray(menus[selected]) ? menus[selected] : []
  // Older login responses have only one menu. Do not reuse it for another company.
  const defaultCode = String(field(login, 'defaultCompanyCode') ?? field(login, 'rvcode') ?? '')
  return selected === defaultCode ? field(login, 'menuList') ?? [] : []
}
export function getMenuPermission(menu, page) {
  const target = normalizePage(page)
  const result = { canView: false, canEdit: false, canDelete: false }
  function visit(items) {
    for (const item of items ?? []) {
      if (target && getMenuPage(item) === target && yes(field(item, 'canView'))) {
        result.canView = true
        result.canEdit ||= yes(field(item, 'canEdit'))
        result.canDelete ||= yes(field(item, 'canDelete'))
      }
      visit(getMenuChildren(item))
    }
  }
  visit(menu)
  return result
}
export function getMenuRoute(item) {
  const page = getMenuPage(item)
  return /^[a-z0-9_-]+$/.test(page) && yes(field(item, 'canView')) ? `/${page}` : null
}

export function normalizeMenus(items) {
  return (Array.isArray(items) ? items : []).map(item => ({ ...item,
    ...Object.fromEntries(['id', 'name', 'icon', 'url', 'page', 'canView', 'canEdit', 'canDelete'].map(key => [key, field(item, key)])),
    submenuItems: normalizeMenus(getMenuChildren(item))
  }));
}
export function visibleMenus(items) {
  return normalizeMenus(items).map(item => ({ ...item, submenuItems: visibleMenus(item.submenuItems) }))
    .filter(item => item.submenuItems.length || yes(item.canView));
}
