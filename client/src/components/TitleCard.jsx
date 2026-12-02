import { Link } from 'react-router-dom';

/**
 * A poster card.
 * - Shows the real poster if the title has one, otherwise a gradient with the title.
 * - `progress` (Continue Watching) adds a red bar showing how much was watched.
 * - `onRemove` adds an ✕ button (e.g. "remove from Continue Watching").
 * - `to` overrides where the card links (default: the details page).
 */
export default function TitleCard({ title, progress, onRemove, to }) {
  const [from, toColor] = title.colors ?? ['#333', '#111'];
  const href = to ?? `/title/${title.id}`;
  return (
    <div className="card">
      <Link to={href} className="card-link" aria-label={`${title.title}${progress ? `, ${progress.percent}% watched` : ''}`}>
        {title.poster ? (
          <img className="card-img" src={title.poster} alt="" loading="lazy" decoding="async" />
        ) : (
          <div className="card-img card-fallback" style={{ background: `linear-gradient(160deg, ${from}, ${toColor})` }}>
            <span className="card-fallback-title">{title.title}</span>
          </div>
        )}
        <div className="card-info">
          <span className="card-title">{title.title}</span>
          <span className="card-meta">
            <span className="rating">★ {title.rating?.toFixed(1)}</span> · {title.year} · <span className="badge">{title.maturity}</span>
          </span>
        </div>
        {progress && (
          <div className="card-progress" aria-hidden="true">
            <div style={{ width: `${Math.max(progress.percent, 2)}%` }} />
          </div>
        )}
      </Link>
      {onRemove && (
        <button className="card-remove" title="Remove from row" aria-label={`Remove ${title.title}`} onClick={() => onRemove(title)}>
          ✕
        </button>
      )}
    </div>
  );
}
