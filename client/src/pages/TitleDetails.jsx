import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import TitleCard from '../components/TitleCard.jsx';
import TrailerModal from '../components/TrailerModal.jsx';
import { useToast } from '../components/Toast.jsx';
import NotFound from './NotFound.jsx';

export default function TitleDetails() {
  const { id } = useParams();
  const [title, setTitle] = useState(null);
  const [error, setError] = useState(null);
  const [showTrailer, setShowTrailer] = useState(false);
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  useEffect(() => {
    setTitle(null);
    setError(null);
    setShowTrailer(false);
    window.scrollTo(0, 0); // arriving from "More Like This" should start at the top
    api(`/titles/${id}`).then(setTitle).catch(setError);
  }, [id]);

  async function toggleList() {
    setSaving(true);
    try {
      await api(`/my-list/${id}`, { method: title.inMyList ? 'DELETE' : 'POST' });
      toast(title.inMyList ? `Removed from My List` : `Added “${title.title}” to My List`);
      setTitle({ ...title, inMyList: !title.inMyList });
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  if (error?.status === 404) return <NotFound message="That title isn't available." />;
  if (error) return <p className="status error">{error.message}</p>;
  if (!title) {
    return (
      <main aria-busy="true">
        <div className="details-hero skeleton" />
      </main>
    );
  }

  const [from, to] = title.colors ?? ['#333', '#111'];
  // Only facts we actually have; nothing is filled in with guesses.
  const cast = title.cast ?? [];
  const facts = [
    ['Director', title.director],
    ['Cast', cast.join(', ')],
    ['Genres', title.genres.join(', ')],
    ['Language', title.language],
    ['Released', title.year],
    ['Duration', title.duration],
    ['Maturity rating', title.maturity],
  ].filter(([, v]) => v !== null && v !== undefined && v !== '');

  return (
    <main className="details">
      <section className="details-hero" style={{ background: `linear-gradient(120deg, ${from}, ${to})` }}>
        {title.backdrop && <img className="hero-img" src={title.backdrop} alt="" />}
        <div className="hero-fade" />
        <div className="details-head">
          {title.poster && <img className="details-poster" src={title.poster} alt={`${title.title} poster`} />}
          <div>
            <h1>{title.title}</h1>
            <p className="meta">
              <span className="rating" title="StreamBox rating">★ {title.rating.toFixed(1)}</span> · {title.year} ·{' '}
              <span className="badge">{title.maturity}</span> · {title.duration} · {title.language}
            </p>
            {cast.length > 0 && (
              <p className="credits"><span className="muted">Starring:</span> {cast.slice(0, 3).join(', ')}{cast.length > 3 ? ', …' : ''}</p>
            )}
            <div className="actions">
              <Link to={`/watch/${title.id}`} className="btn btn-light">
                ▶ {title.progress ? 'Resume' : 'Play'}
              </Link>
              {title.trailer && (
                <button className="btn btn-secondary" onClick={() => setShowTrailer(true)}>🎬 Trailer</button>
              )}
              <button className="btn btn-secondary" onClick={toggleList} disabled={saving} aria-pressed={title.inMyList}>
                {title.inMyList ? '✓ In My List' : '+ My List'}
              </button>
            </div>
            {title.progress && (
              <div className="details-progress">
                <div className="card-progress"><div style={{ width: `${title.progress.percent}%` }} /></div>
                <span className="muted">{title.progress.percent}% watched</span>
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="details-body">
        <p className="synopsis">{title.synopsis}</p>
        <dl className="facts">
          {facts.map(([k, v]) => (
            <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
          ))}
        </dl>
      </section>

      {title.similar.length > 0 && (
        <section className="details-similar">
          <h2>More Like This</h2>
          <div className="grid">{title.similar.map((t) => <TitleCard key={t.id} title={t} />)}</div>
        </section>
      )}

      {showTrailer && <TrailerModal src={title.trailer} title={title.title} onClose={() => setShowTrailer(false)} />}
    </main>
  );
}
