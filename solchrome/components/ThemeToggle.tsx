'use client';
import { useEffect, useState } from 'react';
import Icon from './Icon';

export default function ThemeToggle() {
  const [theme, setTheme] = useState('dark');
  useEffect(() => setTheme(document.documentElement.dataset.theme || 'dark'), []);
  function toggle() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('solchrome-theme', next); } catch {}
  }
  const label = 'Switch to ' + (theme === 'dark' ? 'light' : 'dark') + ' mode';
  return <button type="button" className="btn icon-btn" onClick={toggle} aria-label={label} title={label}><Icon name={theme === 'dark' ? 'sun' : 'moon'} /></button>;
}
