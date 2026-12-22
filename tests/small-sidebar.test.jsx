// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, test } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import HorizontalMenu from '../src/components/HorizontalMenu.jsx';

const menuList = [{
  id: 1,
  name: 'Projects',
  icon: 'ri-building-line',
  submenuItems: [{ id: 2, name: 'Project Details', url: '/Admin/AddUpdateProject', page: 'projectdetails' }]
}];

afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute('data-layout');
  document.documentElement.removeAttribute('data-sidebar-size');
});

function renderMenu(size) {
  document.documentElement.setAttribute('data-layout', 'vertical');
  document.documentElement.setAttribute('data-sidebar-size', size);
  return render(<MemoryRouter><HorizontalMenu layout="vertical" menuList={menuList} /></MemoryRouter>);
}

test('small icon sidebar opens an unclipped-position flyout on hover', () => {
  renderMenu('sm');
  fireEvent.mouseEnter(screen.getByRole('button', { name: 'Projects' }));

  const submenu = document.getElementById('sacchi-sub-1');
  expect(screen.getByRole('button', { name: 'Projects' }).getAttribute('aria-expanded')).toBe('true');
  expect(submenu.classList.contains('vr03-small-sidebar-flyout')).toBe(true);
  expect(submenu.style.position).toBe('fixed');
  expect(submenu.style.left).toContain('vertical-menu-width-sm');
});

test('small hover sidebar expands parent menus on hover', () => {
  renderMenu('sm-hover');
  fireEvent.mouseEnter(screen.getByRole('button', { name: 'Projects' }));

  expect(screen.getByRole('button', { name: 'Projects' }).getAttribute('aria-expanded')).toBe('true');
  expect(document.getElementById('sacchi-sub-1').classList.contains('show')).toBe(true);
  expect(document.getElementById('sacchi-sub-1').style.position).toBe('');
});
