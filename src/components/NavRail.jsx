import { NavLink } from 'react-router-dom';

const ITEMS = [
  {
    to: '/',
    label: 'Today',
    d: 'M3 5h14M3 10h14M3 15h9',
  },
  {
    to: '/monitor',
    label: 'Monitor',
    d: 'M10 2.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15Zm0 3.2V10l3 1.8',
  },
  {
    to: '/plan',
    label: 'Plan',
    d: 'M3.5 4.5h13v11h-13zM3.5 8h13M8 8v7.5',
  },
  {
    to: '/history',
    label: 'History',
    d: 'M4 10a6 6 0 1 0 1.8-4.3M4 4.2V7h2.8M10 6.5V10l2.6 1.6',
  },
];

/**
 * A rail on the left at desktop width, a bar along the bottom on a phone.
 * Four screens; anything more would be a menu, and a menu is a place to hide.
 */
export default function NavRail() {
  return (
    <nav
      aria-label="Screens"
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-hairline bg-ink/95 backdrop-blur-md sm:sticky sm:bottom-auto sm:top-[var(--nowbar-h)] sm:h-[calc(100dvh-var(--nowbar-h))] sm:w-[68px] sm:shrink-0 sm:border-r sm:border-t-0 sm:bg-transparent sm:backdrop-blur-none"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <ul className="flex justify-around sm:flex-col sm:justify-start sm:gap-1 sm:pt-3">
        {ITEMS.map((item) => (
          <li key={item.to} className="flex-1 sm:flex-none">
            <NavLink
              to={item.to}
              end={item.to === '/'}
              className="flex flex-col items-center gap-1 py-2 transition-colors sm:py-2.5"
              style={({ isActive }) => ({
                color: isActive ? 'var(--bone)' : 'var(--slate)',
                boxShadow: isActive ? 'inset 0 2px 0 0 var(--amber)' : 'none',
              })}
            >
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <path
                  d={item.d}
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="mono text-[9px] uppercase tracking-[0.12em]">{item.label}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
