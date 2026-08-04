import { useState } from 'react';
import PropTypes from 'prop-types';
import { buildExport, downloadExport } from '../lib/dataIO.js';
import { getLogicalDay } from '../lib/time.js';
import { store } from '../store/index.js';
import { wipeStorage } from '../store/idbStorage.js';

/**
 * What the user sees instead of a blank page. Whatever went wrong, the data is
 * still in IndexedDB, so the first button offered is the one that gets it out.
 */
export default function Recovery({ title, message, detail }) {
  const [wiping, setWiping] = useState(false);
  const [exported, setExported] = useState(false);

  const onExport = () => {
    try {
      const state = store.getState();
      downloadExport(buildExport(state), state.today?.logicalDate || getLogicalDay());
      setExported(true);
    } catch (err) {
      console.error('[circadia] export from recovery screen failed', err);
    }
  };

  const onWipe = async () => {
    setWiping(true);
    await wipeStorage();
    window.location.href = '/';
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-[620px] flex-col justify-center px-5 py-10">
      <p className="label">Circadia</p>
      <h1 className="screen-title mt-2">{title}</h1>
      <p className="mt-4 text-[14px] leading-relaxed text-slate">{message}</p>

      {detail ? (
        <pre className="mono mt-4 max-h-[180px] overflow-auto border border-hairline bg-ink-2 p-3 text-[11px] leading-relaxed text-slate">
          {detail}
        </pre>
      ) : null}

      <div className="mt-6 flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary" onClick={onExport}>
          {exported ? 'Exported — download again' : 'Export my data'}
        </button>
        <button type="button" className="btn" onClick={() => window.location.reload()}>
          Reload
        </button>
        <a href="/" className="btn">
          Back to today
        </a>
        <button type="button" className="btn btn-danger" onClick={onWipe} disabled={wiping}>
          {wiping ? 'Erasing…' : 'Erase and start fresh'}
        </button>
      </div>

      <p className="mt-6 text-[12px] leading-relaxed text-slate">
        Export first. Erasing removes the schedule, todos and every archived day from this
        browser, and there is no copy anywhere else.
      </p>
    </div>
  );
}

Recovery.propTypes = {
  title: PropTypes.string.isRequired,
  message: PropTypes.string.isRequired,
  detail: PropTypes.string,
};
