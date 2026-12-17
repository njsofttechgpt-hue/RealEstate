const text = value => value == null ? '' : String(value).trim();
const firstValue = (row, keys) => {
  for (const key of keys) {
    const value = text(row[key]);
    if (value) return value;
  }
  return '';
};

export function toExecutiveOptions(rows, firstOption) {
  const options = [{ value: '0', label: firstOption }];
  if (!Array.isArray(rows)) return options;
  const records = [];
  const collectRecords = items => items.forEach(item => {
    if (Array.isArray(item)) collectRecords(item);
    else if (item && typeof item === 'object') records.push(item);
  });
  collectRecords(rows);

  records.forEach(row => {
    const normalized = Object.fromEntries(Object.entries(row).map(([key, value]) => [key.toUpperCase(), value]));
    const value = firstValue(normalized, ['MEMB_CODE', 'MEMBER_CODE', 'EXECUTIVE_CODE', 'CODE', 'ID']);
    if (!value || value === '0') return;
    const label = firstValue(normalized, ['USERDTL', 'MEMB_NAME', 'EXECUTIVE_NAME', 'USER_NAME', 'USERNAME', 'FULL_NAME', 'NAME']) || value;
    options.push({ value, label });
  });
  return options;
}
