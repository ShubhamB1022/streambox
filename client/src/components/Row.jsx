import { useEffect, useRef, useState } from 'react';
import TitleCard from './TitleCard.jsx';

/**
 * A horizontal carousel. Swipe on touch screens; on desktop, hover to reveal ‹ › arrows.
 * cardProps(title) lets the parent add per-card props (progress bar, remove button, link).
 */
export default function Row({ title, items, cardProps }) {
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
    <section className="row" aria-label={title}>
      <h2>{title}</h2>
      <div className="row-viewport">
        {!edges.start && <button className="row-arrow left" aria-label={`Scroll ${title} left`} onClick={() => scroll(-1)}>‹</button>}
        <div className="row-track" ref={track} onScroll={updateEdges}>
          {items.map((t) => <TitleCard key={t.id} title={t} {...cardProps?.(t)} />)}
        </div>
        {!edges.end && <button className="row-arrow right" aria-label={`Scroll ${title} right`} onClick={() => scroll(1)}>›</button>}
      </div>
    </section>
  );
}
