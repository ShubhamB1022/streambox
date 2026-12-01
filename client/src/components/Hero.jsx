import { Link } from 'react-router-dom';

// The big banner at the top of the home page.
export default function Hero({ title }) {
  const [from, to] = title.colors;
  return (
    <section className="hero" style={{ background: `linear-gradient(120deg, ${from}, ${to})` }}>
      <div className="hero-fade" />
      <div className="hero-content">
        <h1>{title.title}</h1>
        <p className="meta">{title.year} · {title.maturity} · {title.duration} · {title.genres.join(', ')}</p>
        <p className="synopsis">{title.synopsis}</p>
        <Link to={`/watch/${title.id}`} className="btn btn-primary">▶ Play</Link>
      </div>
    </section>
  );
}
