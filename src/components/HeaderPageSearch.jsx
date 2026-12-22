import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { localRouteForMenu, menuLeafItems } from '../services/menuRoutes.js';
import './header-page-search.css';

const INPUT_SELECTOR = '#search-options, .dropdown-menu[aria-labelledby="page-header-search-dropdown"] input[type="text"]';

export default function HeaderPageSearch({ menuList = [] }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [activeTarget, setActiveTarget] = useState(null);
  const [targets, setTargets] = useState([]);
  const results = useMemo(() => {
    const search = query.trim().toLocaleLowerCase();
    if (!search) return [];
    return menuLeafItems(menuList)
      .map(item => ({ name: String(item?.name || '').trim(), path: localRouteForMenu(item) }))
      .filter(item => item.name && item.path && item.name.toLocaleLowerCase().includes(search))
      .filter((item, index, pages) => pages.findIndex(page => page.path === item.path) === index)
      .slice(0, 8);
  }, [menuList, query]);
  const resultsRef = useRef(results);
  const navigateRef = useRef(navigate);
  const closeRef = useRef(() => {});
  const selectRef = useRef(() => {});
  resultsRef.current = results;
  navigateRef.current = navigate;

  const closeSearch = () => {
    setQuery('');
    setActiveTarget(null);
    document.querySelectorAll(INPUT_SELECTOR).forEach(input => { input.value = ''; });
    targets.forEach(target => {
      target.element.removeAttribute('data-page-search-active');
      if (target.desktop) target.element.classList.remove('show');
      if (target.mobile) {
        target.element.classList.remove('show');
        const button = document.getElementById('page-header-search-dropdown');
        button?.setAttribute('aria-expanded', 'false');
        button?.closest('.dropdown')?.classList.remove('show');
      }
    });
  };
  closeRef.current = closeSearch;
  selectRef.current = page => {
    closeRef.current();
    navigateRef.current(page.path);
  };

  useEffect(() => {
    const inputs = [...document.querySelectorAll(INPUT_SELECTOR)];
    const entries = [
      { element: document.getElementById('search-dropdown'), desktop: true },
      { element: document.querySelector('.dropdown-menu[aria-labelledby="page-header-search-dropdown"]'), mobile: true }
    ].filter(target => target.element);
    setTargets(entries);

    const updateQuery = event => {
      const value = event.currentTarget.value;
      setQuery(value);
      setActiveTarget(event.currentTarget.id === 'search-options' ? 'desktop' : 'mobile');
      inputs.forEach(input => { if (input !== event.currentTarget) input.value = value; });
    };
    const handleKeyDown = event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeRef.current();
      } else if (event.key === 'Enter') {
        event.preventDefault();
        if (resultsRef.current.length) selectRef.current(resultsRef.current[0]);
      }
    };
    const preventSubmit = event => event.preventDefault();
    const forms = [...new Set(inputs.map(input => input.closest('form')).filter(Boolean))];
    inputs.forEach(input => {
      input.addEventListener('input', updateQuery);
      input.addEventListener('keydown', handleKeyDown);
    });
    forms.forEach(form => form.addEventListener('submit', preventSubmit));

    return () => {
      inputs.forEach(input => {
        input.removeEventListener('input', updateQuery);
        input.removeEventListener('keydown', handleKeyDown);
      });
      forms.forEach(form => form.removeEventListener('submit', preventSubmit));
    };
  }, []);

  useEffect(() => {
    const active = query.trim().length > 0;
    targets.forEach(target => {
      const targetActive = active && (target.desktop ? activeTarget === 'desktop' : activeTarget === 'mobile');
      if (targetActive) target.element.setAttribute('data-page-search-active', 'true');
      else target.element.removeAttribute('data-page-search-active');
      if (target.desktop) target.element.classList.toggle('show', targetActive);
    });
  }, [activeTarget, query, targets]);

  if (!query.trim() || !activeTarget) return null;
  return targets.filter(target => target.desktop ? activeTarget === 'desktop' : activeTarget === 'mobile').map(target => createPortal(
    <div className="header-page-search-results" role="listbox" aria-label="Page search results">
      {results.length
        ? results.map(page => <button type="button" role="option" className="header-page-search-option" key={page.path} onClick={() => selectRef.current(page)}>
            <i className="ri-file-list-3-line" aria-hidden="true" />
            <span>{page.name}</span>
          </button>)
        : <div className="header-page-search-empty" role="status">No pages found</div>}
    </div>,
    target.element
  ));
}
