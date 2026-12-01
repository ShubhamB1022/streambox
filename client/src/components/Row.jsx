import TitleCard from './TitleCard.jsx';

export default function Row({ title, items }) {
  if (!items.length) return null;
  return (
    <section className="row">
      <h2>{title}</h2>
      <div className="row-track">
        {items.map((t) => <TitleCard key={t.id} title={t} />)}
      </div>
    </section>
  );
}
