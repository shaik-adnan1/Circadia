import { useCallback, useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { primeAudioOnFirstGesture } from '../lib/audio.js';
import BreachBanner from './BreachBanner.jsx';
import CommandPalette from './CommandPalette.jsx';
import NavRail from './NavRail.jsx';
import NowBar from './NowBar.jsx';
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts.js';
import { useReminders } from '../hooks/useReminders.js';
import RouteMotion from '../motion/RouteMotion.jsx';

/**
 * The persistent shell. The Now Bar and the reminder engine live here so they
 * survive navigation — except on the Focus screen, which is deliberately bare.
 */
export default function Layout() {
  const location = useLocation();
  const [searchOpen, setSearchOpen] = useState(false);
  const openSearch = useCallback(() => setSearchOpen(true), []);
  const closeSearch = useCallback(() => setSearchOpen(false), []);

  useReminders();
  useKeyboardShortcuts({ onOpenSearch: openSearch });
  useEffect(() => primeAudioOnFirstGesture(), []);

  const bare = location.pathname.startsWith('/focus');

  return (
    <div className="min-h-dvh bg-ink">
      <RouteMotion />
      {bare ? null : (
        <>
          <NowBar />
          <BreachBanner />
        </>
      )}
      <div className="flex">
        {bare ? null : <NavRail />}
        <main className="min-w-0 flex-1 pb-20 sm:pb-0">
          <Outlet />
        </main>
      </div>
      <CommandPalette open={searchOpen} onClose={closeSearch} />
    </div>
  );
}
