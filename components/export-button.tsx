"use client";
import { useState } from 'react';
import type { CSSProperties } from 'react';
import tokens from '../design/tokens.json';
import { EXPORT_SIZES, drawExport, editedHeadline } from '../lib/export-image.mjs';

type ExportTeam = {team_id: string; school?: string; team: string; logoUrl: string | null; logo: HTMLImageElement | null};
export type ExportSpec = {kind: 'tracker' | 'margin'; teams: ExportTeam[]; state: string; date: string; headline: string; series?: unknown; breakdown?: unknown};
export type ExportRecord = (entry: {size: string; gameState: string; clock: string}) => void;

const {light} = tokens.color;
const panelColors = {'--panel-bg': light.surface.value, '--panel-ink': light.text.value, '--panel-line': light.border.value} as CSSProperties;

const HANDLE_KEY = 'courtside.handle';
const savedHandle = () => { try { return window.localStorage.getItem(HANDLE_KEY) ?? ''; } catch { return ''; } };

// A logo that can't be read back from the canvas would block the download, so those fall back to initials.
function loadLogo(url: string | null) {
  return new Promise<HTMLImageElement | null>(resolve => {
    if (!url) return resolve(null);
    const image = new Image();
    const timer = setTimeout(() => resolve(null), 3000);
    image.crossOrigin = 'anonymous';
    image.onload = () => { clearTimeout(timer); resolve(image); };
    image.onerror = () => { clearTimeout(timer); resolve(null); };
    image.src = url;
  });
}

async function render(spec: ExportSpec & {handle: string; size: (typeof EXPORT_SIZES)[number]}) {
  await Promise.all(['400 16px Inter', '500 16px Inter', '600 16px Montserrat', '700 16px Montserrat', '800 16px Montserrat', '700 16px Oswald']
    .map(font => document.fonts.load(font)));
  const teams = await Promise.all(spec.teams.map(async team => ({...team, logo: await loadLogo(team.logoUrl)})));
  const canvas = document.createElement('canvas');
  canvas.width = spec.size.width;
  canvas.height = spec.size.height;
  drawExport(canvas.getContext('2d'), {...spec, teams});
  return new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('empty image')), 'image/png'));
}

/** `clock` is the game clock at the moment of export, logged with the game state. */
export function ExportButton({spec, clock, record, label}: {spec: ExportSpec; clock: string; record: ExportRecord; label: string}) {
  const [open, setOpen] = useState(false);
  const [size, setSize] = useState(EXPORT_SIZES[0].key);
  const [typed, setTyped] = useState<{text: string; key: string} | null>(null);
  const [handle, setHandle] = useState('');
  const [notice, setNotice] = useState('');
  const headline = editedHeadline(typed, spec);
  const chosen = EXPORT_SIZES.find(entry => entry.key === size)!;

  function toggle() {
    if (!open) { setHandle(savedHandle()); setNotice(''); }
    setOpen(!open);
  }
  function changeHandle(value: string) {
    setHandle(value);
    try { window.localStorage.setItem(HANDLE_KEY, value); } catch { /* The handle still works for this visit. */ }
  }
  async function send(copy: boolean) {
    const image = render({...spec, headline, handle: handle.trim(), size: chosen});
    const stamp = {size: `${chosen.width}x${chosen.height}`, gameState: spec.state, clock};
    try {
      if (copy) await navigator.clipboard.write([new ClipboardItem({'image/png': image})]);
      else {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(await image);
        link.download = `courtside-${spec.kind}-${spec.teams.map(team => team.team).join('-')}-${chosen.width}x${chosen.height}.png`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      }
      record(stamp);
      setNotice(copy ? 'Image copied' : 'Image downloaded');
    } catch {
      setNotice(copy ? 'This browser didn’t allow copying. Download the PNG instead.' : 'The image couldn’t be made. Try again.');
    }
  }

  return <div className="export">
    <button type="button" aria-expanded={open} aria-label={`Export the ${label}`} onClick={toggle}>Export</button>
    {open && <div className="export-panel" style={panelColors}>
      <label>Size<select value={size} onChange={event => setSize(event.target.value)}>
        {EXPORT_SIZES.map(entry => <option key={entry.key} value={entry.key}>{entry.label}</option>)}</select></label>
      <label>Headline<textarea rows={2} value={headline} onChange={event => setTyped(editedHeadline.keep(event.target.value, spec))}/></label>
      <label>Your handle<input value={handle} placeholder="@yourname" onChange={event => changeHandle(event.target.value)}/></label>
      {!handle.trim() && <p>Add your handle to export. It’s saved on this device.</p>}
      <div className="export-actions">
        <button type="button" disabled={!handle.trim()} onClick={() => send(false)}>Download PNG</button>
        <button type="button" disabled={!handle.trim()} onClick={() => send(true)}>Copy image</button>
      </div>
      <p role="status">{notice}</p>
    </div>}
  </div>;
}
