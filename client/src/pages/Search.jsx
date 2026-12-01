import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import TitleCard from '../components/TitleCard.jsx';

export default function Search() {
  // Keep the query in the URL (?q=...) so searches can be bookmarked and survive a refresh.
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const [results, setResults] = useState([]);

  useEffect(() => {
    // Debounce: wait 250ms after the user stops typing before calling the API.
    const timer = setTimeout(() => {
      api(`/titles?q=${encodeURIComponent(q)}`).then(setResults).catch(() => setResults([]));
    }, 250);
    return () => clearTimeout(timer);
  }, [q]);

  return (
    <main className="page">
      <input
        className="search-input"
        autoFocus
        placeholder="Search titles or genres (try “comedy”)"
        value={q}
        onChange={(e) => setParams(e.target.value ? { q: e.target.value } : {}, { replace: true })}
      />
      {results.length ? (
        <div className="grid">{results.map((t) => <TitleCard key={t.id} title={t} />)}</div>
      ) : (
        <p className="muted">No titles match “{q}”.</p>
      )}
    </main>
  );
}
