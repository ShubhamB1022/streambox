import { Link } from 'react-router-dom';

// The big banner at the top of the home page: backdrop image (or gradient), Play and More Info.
export default function Hero({ title }) {
  const [from, to] = title.colors ?? ['#333', '#111'];
  return (
    <section className="hero" style={{ background: `linear-gradient(120deg, ${from}, ${to})` }}>
      {title.backdrop && <img className="hero-img" src={title.backdrop} alt="" />}
      <div className="hero-fade" />
      <div className="hero-content">
        <h1>{title.title}</h1>
        <p className="meta">
          <span className="rating">★ {title.rating.toFixed(1)}</span> · {title.year} · <span className="badge">{title.maturity}</span> · {title.duration} · {title.genres.join(', ')}
        </p>
        <p className="synopsis">{title.synopsis}</p>
        <div className="actions">
          <Link to={`/watch/${title.id}`} className="btn btn-light">▶ Play</Link>
          <Link to={`/title/${title.id}`} className="btn btn-secondary">ⓘ More Info</Link>
        </div>
      </div>
    </section>
  );
}
