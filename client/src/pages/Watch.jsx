import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';

export default function Watch() {
  const { id } = useParams();
  const [title, setTitle] = useState(null);
  const [videoUrl, setVideoUrl] = useState('');
  const [inList, setInList] = useState(false);
  const [error, setError] = useState('');

  // Load details, the (login-protected) video URL and My List status in parallel.
  useEffect(() => {
    setTitle(null);
    setError('');
    Promise.all([api(`/titles/${id}`), api(`/titles/${id}/play`), api('/my-list')])
      .then(([t, play, list]) => {
        setTitle(t);
        setVideoUrl(play.videoUrl);
        setInList(list.some((x) => x.id === id));
      })
      .catch((e) => setError(e.message));
  }, [id]);

  async function toggleList() {
    await api(`/my-list/${id}`, { method: inList ? 'DELETE' : 'POST' });
    setInList(!inList);
  }

  if (error) return <p className="status error">{error} · <Link to="/">Back home</Link></p>;
  if (!title) return <p className="status">Loading…</p>;

  return (
    <main className="page watch">
      <video key={videoUrl} className="player" src={videoUrl} controls autoPlay />
      <div className="watch-info">
        <h1>{title.title}</h1>
        <p className="meta">{title.year} · {title.maturity} · {title.duration} · {title.genres.join(', ')}</p>
        <p className="synopsis">{title.synopsis}</p>
        <button className="btn btn-secondary" onClick={toggleList}>{inList ? '✓ In My List' : '+ My List'}</button>
      </div>
    </main>
  );
}
