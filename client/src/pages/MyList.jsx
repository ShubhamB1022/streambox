import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import TitleCard from '../components/TitleCard.jsx';
import { GridSkeleton } from '../components/Skeleton.jsx';
import { useToast } from '../components/Toast.jsx';

export default function MyList() {
  const [items, setItems] = useState(null);
  const toast = useToast();

  useEffect(() => {
    api('/my-list').then(setItems).catch((e) => { setItems([]); toast(e.message, 'error'); });
  }, [toast]);

  async function remove(title) {
    try {
      setItems(await api(`/my-list/${title.id}`, { method: 'DELETE' }));
      toast(`Removed “${title.title}” from My List`);
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  return (
    <main className="page">
      <h1>My List</h1>
      {items === null ? (
        <GridSkeleton />
      ) : items.length ? (
        <div className="grid">{items.map((t) => <TitleCard key={t.id} title={t} onRemove={remove} />)}</div>
      ) : (
        <div className="empty">
          <p className="muted">Nothing saved yet. Open a title and press “+ My List”.</p>
          <Link to="/" className="btn btn-primary">Browse titles</Link>
        </div>
      )}
    </main>
  );
}
