import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { useToast } from '../../components/Toast.jsx';

// Admin home: totals, the movie table, categories and recent viewing activity.
// Every request here is re-checked by the server (requireAdmin).
export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [titles, setTitles] = useState(null);
  const [categories, setCategories] = useState([]);
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(null); // id waiting for a second click
  const toast = useToast();

  const load = useCallback(() => {
    Promise.all([api('/admin/stats'), api('/admin/titles'), api('/admin/categories')])
      .then(([s, t, c]) => { setStats(s); setTitles(t); setCategories(c); setError(''); })
      .catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  async function toggleFeatured(t) {
    try {
      await api(`/admin/titles/${t.id}/featured`, { method: 'PATCH', body: { featured: !t.featured } });
      toast(t.featured ? `“${t.title}” removed from the homepage banner` : `“${t.title}” featured on the homepage`);
      load();
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  async function remove(t) {
    if (confirmDelete !== t.id) return setConfirmDelete(t.id); // first click asks for confirmation
    try {
      await api(`/admin/titles/${t.id}`, { method: 'DELETE' });
      toast(`Deleted “${t.title}”`);
      setConfirmDelete(null);
      load();
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  if (error) return <main className="page"><p className="error">{error}</p></main>;
  if (!stats || !titles) return <p className="status">Loading dashboard…</p>;

  const categoryName = (key) => categories.find((c) => c.key === key)?.title ?? key;

  return (
    <main className="page admin">
      <div className="admin-head">
        <h1>Admin dashboard</h1>
        <Link to="/admin/titles/new" className="btn btn-primary">+ Add movie</Link>
      </div>

      <section className="stat-cards">
        <Stat label="Movies" value={stats.titles} />
        <Stat label="Users" value={stats.users} />
        <Stat label="Plays" value={stats.plays} hint="viewer–title pairs" />
        <Stat label="Featured" value={stats.featured} hint="in the homepage banner" />
      </section>

      <section className="panel">
        <h2>Movies</h2>
        <div className="table-wrap">
          <table className="admin-table">
            <thead>
              <tr><th>Movie</th><th>Year</th><th>Rating</th><th>Categories</th><th>Plays</th><th>Featured</th><th><span className="sr-only">Actions</span></th></tr>
            </thead>
            <tbody>
              {titles.map((t) => (
                <tr key={t.id}>
                  <td>
                    <div className="table-title">
                      {t.poster ? <img src={t.poster} alt="" /> : <span className="thumb" style={{ background: `linear-gradient(160deg, ${t.colors?.[0]}, ${t.colors?.[1]})` }} />}
                      <Link to={`/title/${t.id}`}>{t.title}</Link>
                    </div>
                  </td>
                  <td>{t.year}</td>
                  <td>★ {t.rating.toFixed(1)}</td>
                  <td className="muted">{t.categories.map(categoryName).join(', ') || '—'}</td>
                  <td>{t.plays}</td>
                  <td>
                    <label className="switch" title="Show in the homepage banner">
                      <input type="checkbox" checked={t.featured} onChange={() => toggleFeatured(t)} aria-label={`Feature ${t.title}`} />
                      <span />
                    </label>
                  </td>
                  <td>
                    <div className="row-actions">
                      <Link to={`/admin/titles/${t.id}/edit`} className="btn btn-small btn-secondary">Edit</Link>
                      <button className={`btn btn-small ${confirmDelete === t.id ? 'btn-primary' : 'btn-ghost'}`}
                        onClick={() => remove(t)} onBlur={() => setConfirmDelete(null)}>
                        {confirmDelete === t.id ? 'Confirm delete' : 'Delete'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="admin-columns">
        <CategoryManager categories={categories} onChange={load} />
        <section className="panel">
          <h2>Recent activity</h2>
          {stats.recentActivity.length ? (
            <ul className="activity">
              {stats.recentActivity.map((a) => (
                <li key={`${a.user}-${a.titleId}-${a.updatedAt}`}>
                  <strong>{a.user}</strong> watched <Link to={`/title/${a.titleId}`}>{a.title}</Link>
                  <span className="muted"> · {Math.min(a.percent, 100)}% · {new Date(a.updatedAt).toLocaleString()}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">No one has watched anything yet.</p>
          )}
        </section>
      </div>
    </main>
  );
}

function Stat({ label, value, hint }) {
  return (
    <div className="stat">
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
      {hint && <div className="muted small">{hint}</div>}
    </div>
  );
}

// Add, rename and delete the categories shown as homepage rows.
function CategoryManager({ categories, onChange }) {
  const [newName, setNewName] = useState('');
  const [editing, setEditing] = useState(null); // { key, title }
  const [confirmKey, setConfirmKey] = useState(null);
  const toast = useToast();

  async function run(request, message) {
    try {
      await request();
      toast(message);
      onChange();
      return true;
    } catch (e) {
      toast(e.message, 'error');
      return false;
    }
  }

  async function add(e) {
    e.preventDefault();
    if (await run(() => api('/admin/categories', { method: 'POST', body: { title: newName } }), `Added “${newName}”`)) setNewName('');
  }
  async function rename(e) {
    e.preventDefault();
    if (await run(() => api(`/admin/categories/${editing.key}`, { method: 'PUT', body: { title: editing.title } }), 'Category renamed')) setEditing(null);
  }
  async function remove(c) {
    if (confirmKey !== c.key) return setConfirmKey(c.key);
    await run(() => api(`/admin/categories/${c.key}`, { method: 'DELETE' }), `Deleted “${c.title}”`);
    setConfirmKey(null);
  }

  return (
    <section className="panel">
      <h2>Categories</h2>
      <p className="muted small">Each category is a row on the homepage. Deleting one keeps its movies.</p>
      <ul className="category-list">
        {categories.map((c) => (
          <li key={c.key}>
            {editing?.key === c.key ? (
              <form onSubmit={rename} className="inline-form">
                <input value={editing.title} maxLength={40} required autoFocus aria-label="Category name"
                  onChange={(e) => setEditing({ ...editing, title: e.target.value })} />
                <button className="btn btn-small btn-primary">Save</button>
                <button type="button" className="btn btn-small btn-ghost" onClick={() => setEditing(null)}>Cancel</button>
              </form>
            ) : (
              <>
                <span>{c.title} <span className="muted small">({c.count})</span></span>
                <span className="row-actions">
                  <button className="btn btn-small btn-ghost" onClick={() => setEditing({ key: c.key, title: c.title })}>Rename</button>
                  <button className={`btn btn-small ${confirmKey === c.key ? 'btn-primary' : 'btn-ghost'}`}
                    onClick={() => remove(c)} onBlur={() => setConfirmKey(null)}>
                    {confirmKey === c.key ? 'Confirm' : 'Delete'}
                  </button>
                </span>
              </>
            )}
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="inline-form">
        <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="New category, e.g. Family Night" maxLength={40} required aria-label="New category name" />
        <button className="btn btn-small btn-primary">Add</button>
      </form>
    </section>
  );
}
