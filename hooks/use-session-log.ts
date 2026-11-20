"use client";
import { useCallback, useEffect, useRef, useState } from 'react';
import { SessionLog } from '../lib/session-log.mjs';

export function useSessionLog() {
  const recorder = useRef<any>(null);
  const [info, setInfo] = useState<any>(null);
  const [downloadMessage, setDownloadMessage] = useState('');

  useEffect(() => {
    let storage: Storage | null = null;
    try { storage = window.sessionStorage; } catch { /* Recording can continue in memory. */ }
    if (!recorder.current) recorder.current = new SessionLog({ storage, onChange: setInfo });
    const log = recorder.current;
    log.record({ type: 'page_open', visibility: document.visibilityState, online: navigator.onLine });
    const visibility = () => log.record({ type: 'visibility_changed', visibility: document.visibilityState });
    const connectivity = () => log.record({ type: 'connectivity_changed', online: navigator.onLine });
    const leaving = () => log.record({ type: 'page_hidden_or_closed', visibility: document.visibilityState });
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('online', connectivity);
    window.addEventListener('offline', connectivity);
    window.addEventListener('pagehide', leaving);
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('online', connectivity);
      window.removeEventListener('offline', connectivity);
      window.removeEventListener('pagehide', leaving);
    };
  }, []);

  const record = useCallback((event: any) => { recorder.current?.record(event); }, []);
  const download = useCallback(() => {
    const log = recorder.current;
    if (!log) return;
    let url: string | null = null;
    try {
      log.record({ type: 'download_requested' });
      const payload = log.export();
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `courtside-wbb-session-${new Date(payload.exportedAt).toISOString().replaceAll(':', '-').replace(/\.\d{3}Z$/, 'Z')}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setDownloadMessage('Session log download started.');
    } catch {
      setDownloadMessage('The session log could not be downloaded. Try again from Feed status.');
    } finally {
      if (url) { const objectUrl = url; window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000); }
    }
  }, []);
  return { info, record, download, downloadMessage };
}
