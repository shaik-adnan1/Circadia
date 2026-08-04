import { createBrowserRouter } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import Focus from './screens/Focus.jsx';
import History from './screens/History.jsx';
import Monitor from './screens/Monitor.jsx';
import Plan from './screens/Plan.jsx';
import Recovery from './screens/Recovery.jsx';
import RouteError from './screens/RouteError.jsx';
import Today from './screens/Today.jsx';

/**
 * One router, defined once. The Now Bar and the reminder engine live in the
 * layout route so they survive navigation.
 */
export const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <Today /> },
      { path: 'focus/:blockId', element: <Focus /> },
      { path: 'monitor', element: <Monitor /> },
      { path: 'plan', element: <Plan /> },
      { path: 'history', element: <History /> },
      {
        path: '*',
        element: (
          <Recovery
            title="No screen at that address"
            message="Circadia has five screens: Today, Focus, Monitor, Plan and History. Nothing lives at the address you asked for."
          />
        ),
      },
    ],
  },
]);
