import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import TitleCard from '../components/TitleCard.jsx';
import { GridSkeleton } from '../components/Skeleton.jsx';

export default function Search() {
  // Keep the query in the URL (?q=...) so searches can be bookmarked and survive a refresh.
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const [results, setResults] = useState(null); // null = still loading
  const [error, setError] = useState('');

  useEffect(() => {
    setResults(null);
    // Debounce: wait 250ms after the user stops typing before calling the API.
    const timer = setTimeout(() => {
      api(`/titles?q=${encodeURIComponent(q)}`)
        .then((r) => { setResults(r); setError(''); })
        .catch((e) => { setResults([]); setError(e.message); });
    }, 250);
    return () => clearTimeout(timer);
  }, [q]);

  return (
    <main className="page">
      <input
        className="search-input"
        type="search"
        autoFocus
        aria-label="Search"
        placeholder="Search titles, genres or languages (try “comedy”)"
        value={q}
        onChange={(e) => setParams(e.target.value ? { q: e.target.value } : {}, { replace: true })}
      />
      {error && <p className="error">{error}</p>}
      {results === null ? (
        <GridSkeleton />
      ) : results.length ? (
        <div className="grid">{results.map((t) => <TitleCard key={t.id} title={t} />)}</div>
      ) : (
        <p className="muted empty">No titles match “{q}”. Try a genre like “drama” or “sci-fi”.</p>
      )}
    </main>
  );
}
