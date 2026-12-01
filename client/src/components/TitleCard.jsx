import { Link } from 'react-router-dom';

// A poster. We draw it from the title's colours instead of using copyrighted artwork.
export default function TitleCard({ title }) {
  const [from, to] = title.colors;
  return (
    <Link to={`/watch/${title.id}`} className="card" style={{ background: `linear-gradient(160deg, ${from}, ${to})` }}>
      <span className="card-title">{title.title}</span>
      <span className="card-meta">{title.year} · {title.maturity} · {title.duration}</span>
    </Link>
  );
}
