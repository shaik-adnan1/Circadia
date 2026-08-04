import { isRouteErrorResponse, useRouteError } from 'react-router-dom';
import Recovery from './Recovery.jsx';

/**
 * The router's error element. Anything a loader, action or render throws lands
 * here rather than in a white screen.
 */
export default function RouteError() {
  const error = useRouteError();

  if (isRouteErrorResponse(error) && error.status === 404) {
    return (
      <Recovery
        title="No screen at that address"
        message="Circadia has five screens: Today, Focus, Monitor, Plan and History. Nothing lives at the address you asked for."
      />
    );
  }

  const detail =
    error instanceof Error
      ? `${error.message}\n\n${error.stack || ''}`.trim()
      : typeof error === 'string'
        ? error
        : JSON.stringify(error, null, 2);

  return (
    <Recovery
      title="Something crashed"
      message="The screen failed to render. Your data is untouched in this browser — export it before doing anything else."
      detail={detail}
    />
  );
}
