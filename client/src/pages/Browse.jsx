import { useEffect, useState } from 'react';
import { api } from '../api.js';
import Hero from '../components/Hero.jsx';
import Row from '../components/Row.jsx';

export default function Browse() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/titles/home').then(setData).catch((e) => setError(e.message));
  }, []);

  if (error) return <p className="status error">{error}</p>;
  if (!data) return <p className="status">Loading…</p>;

  return (
    <main>
      <Hero title={data.featured} />
      <div className="rows">
        {data.rows.map((r) => <Row key={r.key} title={r.title} items={r.items} />)}
      </div>
    </main>
  );
}
