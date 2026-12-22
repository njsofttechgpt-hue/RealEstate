import { useCallback, useRef, useState } from 'react';
import { showToast } from '../components/ToastNotifications.jsx';

export function useToastState(initialValue, type) {
  const [value, setValue] = useState(initialValue);
  const currentValue = useRef(initialValue);
  const updateValue = useCallback(nextValue => {
    const next = typeof nextValue === 'function' ? nextValue(currentValue.current) : nextValue;
    currentValue.current = next;
    setValue(next);
    if (next != null && String(next).trim()) showToast(type, next instanceof Error ? next.message : next);
  }, [type]);
  return [value, updateValue];
}
