"use client";
export function SessionLogPanel({ info, download, downloadMessage }: { info: any, download: () => void, downloadMessage: string }) {
  return <section className="panel session-log-panel" aria-label="Session recording">
    <div className="section-heading"><h2>Session log</h2><button onClick={download} disabled={!info}>Download session log</button></div>
    <p>{info ? `Recording since ${new Date(info.startedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} · ${info.entries.toLocaleString()} entries` : 'Starting session recording…'}</p>
    <p className="note">{info?.persistence === 'tab' ? 'Saved in this tab and retained through reloads. Download before closing the tab.' : 'Recording in memory only. Download before reloading or closing the tab.'}</p>
    <p className="note">The JSON file includes refresh timing, score and clock snapshots, team and player totals, play changes, errors, retries, pauses, and final confirmation. Existing plays at first observation are marked as a baseline.</p>
    {!!info?.droppedEntries && <p className="warning" role="status">{info.droppedEntries.toLocaleString()} older entries exceeded the recording limit and were dropped. This export is a partial session; download now.</p>}
    {!!info?.notice && <p className="warning" role="status">{info.notice}</p>}
    <p className="note" role="status">{downloadMessage}</p>
  </section>;
}
