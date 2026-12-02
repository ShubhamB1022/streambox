import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import TitleCard from '../components/TitleCard.jsx';
import { GridSkeleton } from '../components/Skeleton.jsx';

const PAGE_SIZE = 24;
const SORTS = [
  ['relevance', 'Best match'],
  ['rating', 'Highest rated'],
  ['newest', 'Newest'],
  ['title', 'A–Z'],
];
const FILTER_KEYS = ['genre', 'language', 'decade'];

export default function Search() {
  // Every choice lives in the URL (?q=&genre=&sort=...), so a search can be
  // bookmarked, shared, and survives a refresh or the Back button.
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const filters = Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) ?? '']));
  const sort = params.get('sort') ?? 'relevance';

  const [result, setResult] = useState(null); // { items, total, page, pages, facets }
  const [facets, setFacets] = useState({ genres: [], languages: [], decades: [] });
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');

  const setParam = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
  };
  const clearFilters = () => {
    const next = new URLSearchParams(params);
    FILTER_KEYS.forEach((k) => next.delete(k));
    setParams(next, { replace: true });
  };

  const query = (page) => {
    const p = new URLSearchParams({ q, sort, page: String(page), limit: String(PAGE_SIZE) });
    FILTER_KEYS.forEach((k) => filters[k] && p.set(k, filters[k]));
    return `/titles/search?${p}`;
  };

  // Load page 1 whenever the query, filters or sort change (debounced while typing).
  const key = params.toString();
  useEffect(() => {
    let cancelled = false;
    setResult(null);
    const timer = setTimeout(() => {
      api(query(1))
        .then((r) => { if (!cancelled) { setResult(r); setFacets(r.facets); setError(''); } })
        .catch((e) => { if (!cancelled) { setResult({ items: [], total: 0, page: 1, pages: 1 }); setError(e.message); } });
    }, 250);
    return () => { cancelled = true; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  async function loadMore() {
    setLoadingMore(true);
    try {
      const r = await api(query(result.page + 1));
      setResult({ ...r, items: [...result.items, ...r.items] });
    } catch (e) {
      setError(e.message);
    } finally {
      setLoadingMore(false);
    }
  }

  const activeFilters = FILTER_KEYS.filter((k) => filters[k]).length;

  return (
    <main className="page search-page">
      <SearchBox value={q} onChange={(v) => setParam('q', v)} />

      <div className="filters" role="group" aria-label="Filters">
        <Select label="Genre" value={filters.genre} onChange={(v) => setParam('genre', v)} options={facets.genres} all="All genres" />
        <Select label="Language" value={filters.language} onChange={(v) => setParam('language', v)} options={facets.languages} all="All languages" />
        <Select label="Released" value={filters.decade} onChange={(v) => setParam('decade', v)} options={facets.decades} all="Any year" />
        <Select label="Sort by" value={sort} onChange={(v) => setParam('sort', v === 'relevance' ? '' : v)} options={SORTS} />
        {activeFilters > 0 && <button className="btn btn-small btn-ghost" onClick={clearFilters}>Clear filters ({activeFilters})</button>}
      </div>

      {error && <p className="error">{error}</p>}

      {result === null ? (
        <GridSkeleton />
      ) : result.items.length ? (
        <>
          <p className="muted result-count" aria-live="polite">
            {result.total} {result.total === 1 ? 'title' : 'titles'}{q && <> for “{q}”</>}
          </p>
          <div className="grid">{result.items.map((t) => <TitleCard key={t.id} title={t} />)}</div>
          {result.page < result.pages && (
            <div className="load-more">
              <button className="btn btn-secondary" onClick={loadMore} disabled={loadingMore}>
                {loadingMore ? 'Loading…' : `Show more (${result.total - result.items.length} left)`}
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="empty-state">
          <h2>No matches{q && <> for “{q}”</>}</h2>
          <p className="muted">Try a different spelling, a genre like “drama”, a director or an actor{activeFilters ? ', or fewer filters' : ''}.</p>
          {activeFilters > 0 && <button className="btn btn-primary" onClick={clearFilters}>Clear filters</button>}
        </div>
      )}
    </main>
  );
}

function Select({ label, value, onChange, options, all }) {
  return (
    <label className="select">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {all && <option value="">{all}</option>}
        {options.map((o) => {
          const [v, text] = Array.isArray(o) ? o : [o, o];
          return <option key={v} value={v}>{text}</option>;
        })}
      </select>
    </label>
  );
}

// The search input with a suggestions list. ↑/↓ move through suggestions, Enter opens
// one, Escape closes the list.
function SearchBox({ value, onChange }) {
  const navigate = useNavigate();
  const [text, setText] = useState(value);
  const [suggestions, setSuggestions] = useState([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const boxRef = useRef(null);

  // Keep the box in sync if the URL changes (e.g. Back button).
  useEffect(() => setText(value), [value]);

  // Update the results 250ms after typing stops, and fetch up to 6 suggestions.
  useEffect(() => {
    const timer = setTimeout(() => {
      if (text !== value) onChange(text);
      if (!text.trim()) return setSuggestions([]);
      api(`/titles/search?q=${encodeURIComponent(text)}&limit=6`).then((r) => setSuggestions(r.items)).catch(() => setSuggestions([]));
    }, 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  useEffect(() => {
    const onClick = (e) => { if (!boxRef.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  function onKeyDown(e) {
    if (!open || !suggestions.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => (a + 1) % suggestions.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => (a <= 0 ? suggestions.length - 1 : a - 1)); }
    else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); navigate(`/title/${suggestions[active].id}`); }
    else if (e.key === 'Escape') setOpen(false);
  }

  const showList = open && text.trim() && suggestions.length > 0;
  return (
    <div className="search-box" ref={boxRef}>
      <input
        className="search-input"
        type="search"
        autoFocus
        role="combobox"
        aria-label="Search"
        aria-expanded={Boolean(showList)}
        aria-controls="search-suggestions"
        aria-activedescendant={active >= 0 ? `suggestion-${active}` : undefined}
        autoComplete="off"
        placeholder="Search titles, genres, directors or actors"
        value={text}
        onChange={(e) => { setText(e.target.value); setOpen(true); setActive(-1); }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
      />
      {showList && (
        <ul className="suggestions" id="search-suggestions" role="listbox">
          {suggestions.map((t, i) => (
            <li key={t.id} id={`suggestion-${i}`} role="option" aria-selected={i === active}>
              <Link to={`/title/${t.id}`} className={i === active ? 'active' : ''} onMouseEnter={() => setActive(i)}>
                {t.poster ? <img src={t.poster} alt="" loading="lazy" /> : <span className="thumb" style={{ background: `linear-gradient(160deg, ${t.colors?.[0]}, ${t.colors?.[1]})` }} />}
                <span>
                  <strong>{t.title}</strong>
                  <span className="muted small"> {t.year} · {t.genres.join(', ')}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
