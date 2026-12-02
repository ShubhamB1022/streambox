import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import TitleCard from './TitleCard.jsx';

/**
 * A horizontal carousel. Swipe on touch screens; on desktop, hover to reveal ‹ › arrows.
 * cardProps(title) lets the parent add per-card props (progress bar, remove button, link).
 * variant="top10" shows big rank numbers beside the posters.
 */
export default function Row({ title, items, cardProps, variant }) {
  const track = useRef(null);
  const [edges, setEdges] = useState({ start: true, end: false });

  // Hide the left arrow at the start and the right arrow at the end.
  function updateEdges() {
    const el = track.current;
    if (!el) return;
    setEdges({ start: el.scrollLeft <= 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 });
  }

  useEffect(() => {
    updateEdges();
    window.addEventListener('resize', updateEdges);
    return () => window.removeEventListener('resize', updateEdges);
  }, [items.length]);

  const scroll = (dir) => track.current.scrollBy({ left: dir * track.current.clientWidth * 0.85, behavior: 'smooth' });

  if (!items.length) return null;
  return (
    <section className={`row ${variant === 'top10' ? 'row-top10' : ''}`} aria-label={title}>
      <h2>{title}</h2>
      <div className="row-viewport">
        {!edges.start && <button className="row-arrow left" aria-label={`Scroll ${title} left`} onClick={() => scroll(-1)}>‹</button>}
        <div className="row-track" ref={track} onScroll={updateEdges}>
          {variant === 'top10'
            ? items.map((t, i) => <TopTenCard key={t.id} rank={i + 1} title={t} />)
            : items.map((t) => <TitleCard key={t.id} title={t} {...cardProps?.(t)} />)}
        </div>
        {!edges.end && <button className="row-arrow right" aria-label={`Scroll ${title} right`} onClick={() => scroll(1)}>›</button>}
      </div>
    </section>
  );
}

// A "Top 10" entry: the rank drawn as a big outlined number with the poster beside it.
function TopTenCard({ rank, title }) {
  return (
    <Link to={`/title/${title.id}`} className="top10-card" aria-label={`Number ${rank}: ${title.title}`}>
      <span className="top10-rank" aria-hidden="true">{rank}</span>
      <span className="top10-poster">
        <TitleCardImage title={title} />
      </span>
    </Link>
  );
}

function TitleCardImage({ title }) {
  const [from, to] = title.colors ?? ['#333', '#111'];
  return title.poster
    ? <img className="card-img" src={title.poster} alt="" loading="lazy" decoding="async" />
    : <span className="card-img card-fallback" style={{ background: `linear-gradient(160deg, ${from}, ${to})` }}><span className="card-fallback-title">{title.title}</span></span>;
}
