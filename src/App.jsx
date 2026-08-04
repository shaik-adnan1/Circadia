import { Provider } from 'react-redux';
import { RouterProvider } from 'react-router-dom';
import { PersistGate } from 'redux-persist/integration/react';
import ClockProvider from './app/ClockProvider.jsx';
import ToastProvider from './app/ToastProvider.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import SmoothScrollProvider from './motion/SmoothScrollProvider.jsx';
import { router } from './router.jsx';
import { persistor, store } from './store/index.js';
import { bootstrap } from './store/thunks.js';

function Boot() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-ink">
      <p className="mono text-[11px] uppercase tracking-[0.2em] text-slate">reading the day…</p>
    </div>
  );
}

/**
 * Rehydration finishes before anything renders, then `bootstrap` reconciles the
 * stored day against the wall clock: roll a finished day into history, build
 * the current one, resume a block that was running when the tab closed.
 */
function onBeforeLift() {
  store.dispatch(bootstrap(new Date().toISOString()));
}

export default function App() {
  return (
    <ErrorBoundary>
      <Provider store={store}>
        <PersistGate loading={<Boot />} persistor={persistor} onBeforeLift={onBeforeLift}>
          <ToastProvider>
            <ClockProvider>
              <SmoothScrollProvider>
                <RouterProvider router={router} />
              </SmoothScrollProvider>
            </ClockProvider>
          </ToastProvider>
        </PersistGate>
      </Provider>
    </ErrorBoundary>
  );
}
