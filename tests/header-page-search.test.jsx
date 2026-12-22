// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, test } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import HeaderPageSearch from '../src/components/HeaderPageSearch.jsx';

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
});

function SearchMarkup() {
  return <div>
    <form className="app-search">
      <input id="search-options" type="text" />
      <div id="search-dropdown"><div data-simplebar="">Legacy search placeholder</div></div>
    </form>
    <div className="dropdown-menu" aria-labelledby="page-header-search-dropdown">
      <form><input type="text" /></form>
    </div>
  </div>;
}

function CurrentPath() {
  const location = useLocation();
  return <output data-testid="current-path">{location.pathname}</output>;
}

test('header search lists permitted page names and opens the selected page', async () => {
  render(<MemoryRouter><>
    <SearchMarkup />
    <HeaderPageSearch menuList={[
      { id: 18, name: 'Plot Details', url: '/Admin/AddUpdatePlot', page: 'plotdetails' },
      { id: 4, name: 'Dashboard', url: '/Admin/Dashboard', page: 'dashboard' }
    ]} />
    <CurrentPath />
  </></MemoryRouter>);

  fireEvent.input(document.getElementById('search-options'), { target: { value: 'plot' } });
  fireEvent.click(await screen.findByRole('option', { name: 'Plot Details' }));

  await waitFor(() => expect(screen.getByTestId('current-path').textContent).toBe('/plotdetails'));
  expect(document.getElementById('search-options').value).toBe('');
});

test('header search does not show pages outside the permitted menu list', async () => {
  render(<MemoryRouter>
    <SearchMarkup />
    <HeaderPageSearch menuList={[{ id: 4, name: 'Dashboard', url: '/Admin/Dashboard', page: 'dashboard' }]} />
  </MemoryRouter>);

  fireEvent.input(document.getElementById('search-options'), { target: { value: 'plot' } });

  expect((await screen.findByRole('status')).textContent).toBe('No pages found');
  expect(screen.queryByRole('option')).toBeNull();
});
