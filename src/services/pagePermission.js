import { normalizeMenus } from '../utils/menuAccess.js';
export function getPagePermission(menuList, menuId) {
  const flatten = items => items.flatMap(x => [x, ...flatten(x.submenuItems || [])]);
  const menu = flatten(normalizeMenus(menuList)).find(x => Number(x.id) === Number(menuId));
  const yes = value => String(value ?? '').trim().toUpperCase() === 'Y';
  const canView = yes(menu?.canView);
  return {
    found: Boolean(menu),
    name: String(menu?.name ?? '').trim(),
    canView,
    canEdit: canView && yes(menu?.canEdit),
    canDelete: canView && yes(menu?.canDelete)
  };
}
