import { notFound } from 'next/navigation';

export default function VisualsPreview() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <main className="studio"><h1>Visuals preview</h1><p>No visuals have been added yet.</p></main>;
}
