import { notFound } from 'next/navigation';
import { PreviewClient } from './preview-client';

export default async function VisualsPreview() {
  // The test games are imported inside this branch, so a production build leaves them out.
  if (process.env.NODE_ENV !== 'production') {
    const { previewGames } = await import('./states.mjs');
    return <PreviewClient games={previewGames()}/>;
  }
  notFound();
}
