import { useEffect, useState } from 'react';
import { api } from '../api.js';
import TitleCard from '../components/TitleCard.jsx';

export default function MyList() {
  const [items, setItems] = useState(null);

  useEffect(() => {
    api('/my-list').then(setItems).catch(() => setItems([]));
  }, []);

  if (!items) return <p className="status">Loading…</p>;
  return (
    <main className="page">
      <h1>My List</h1>
      {items.length ? (
        <div className="grid">{items.map((t) => <TitleCard key={t.id} title={t} />)}</div>
      ) : (
        <p className="muted">Nothing saved yet. Open a title and press “+ My List”.</p>
      )}
    </main>
  );
}
