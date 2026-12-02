import { useEffect, useState } from 'react';
import { api } from '../api.js';
import Hero from '../components/Hero.jsx';
import Row from '../components/Row.jsx';
import { HomeSkeleton } from '../components/Skeleton.jsx';
import { useToast } from '../components/Toast.jsx';

export default function Browse() {
  const [data, setData] = useState(null);
  const [hero, setHero] = useState(null);
  const [error, setError] = useState('');
  const toast = useToast();

  function load() {
    setError('');
    api('/titles/home')
      .then((d) => {
        setData(d);
        // A different featured title on each visit.
        setHero(d.heroes[Math.floor(Math.random() * d.heroes.length)] ?? null);
      })
      .catch((e) => setError(e.message));
  }
  useEffect(load, []);

  async function removeFromContinue(title) {
    const before = data.continueWatching;
    setData({ ...data, continueWatching: before.filter((t) => t.id !== title.id) }); // update the UI immediately
    try {
      await api(`/progress/${title.id}`, { method: 'DELETE' });
      toast(`Removed “${title.title}” from Continue Watching`);
    } catch (e) {
      setData((d) => ({ ...d, continueWatching: before })); // put it back if the server failed
      toast(e.message, 'error');
    }
  }

  if (error) {
    return (
      <div className="status">
        <p className="error">Couldn't load StreamBox: {error}</p>
        <button className="btn btn-primary" onClick={load}>Try again</button>
      </div>
    );
  }
  if (!data) return <HomeSkeleton />;

  return (
    <main>
      {hero && <Hero title={hero} />}
      <div className={`rows ${hero ? '' : 'rows-no-hero'}`}>
        <Row
          title="Continue Watching"
          items={data.continueWatching}
          cardProps={(t) => ({ progress: t.progress, onRemove: removeFromContinue, to: `/watch/${t.id}` })}
        />
        {/* Older API responses have no recommended/top10 fields, hence the ?? [] */}
        <Row title="Recommended For You" items={data.recommended ?? []} />
        <Row title="Top 10 on StreamBox Today" items={data.top10 ?? []} variant="top10" />
        {data.rows.map((r) => <Row key={r.key} title={r.title} items={r.items} />)}
      </div>
    </main>
  );
}
