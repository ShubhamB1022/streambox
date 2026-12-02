import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../api.js';
import { useToast } from '../../components/Toast.jsx';
import NotFound from '../NotFound.jsx';

const MATURITY = ['All', '7+', '13+', '16+', '18+'];
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const EMPTY = {
  title: '', synopsis: '', year: String(new Date().getFullYear()), duration: '', language: 'English',
  maturity: '13+', rating: '7.0', genres: '', categories: [], video: '', trailer: '', poster: '', backdrop: '', featured: false,
  director: '', cast: '',
};

// One form for both "Add movie" (/admin/titles/new) and "Edit" (/admin/titles/:id/edit).
export default function AdminTitleForm() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState(isEdit ? null : EMPTY);
  const [categories, setCategories] = useState([]);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    api('/admin/categories').then(setCategories).catch((e) => toast(e.message, 'error'));
    if (!isEdit) return;
    api(`/admin/titles/${id}`)
      .then((t) => setForm({
        ...t,
        year: String(t.year),
        rating: String(t.rating),
        genres: t.genres.join(', '),
        director: t.director ?? '',
        cast: (t.cast ?? []).join(', '),
        trailer: t.trailer ?? '',
        poster: t.poster ?? '',
        backdrop: t.backdrop ?? '',
      }))
      .catch((e) => (e.status === 404 ? setNotFound(true) : toast(e.message, 'error')));
  }, [id, isEdit, toast]);

  // Editing a field clears its error message.
  const clearError = (field) => setErrors((e) => (e[field] ? { ...e, [field]: undefined } : e));

  const set = (field) => (e) => {
    setForm({ ...form, [field]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
    clearError(field);
  };

  function toggleCategory(key) {
    setForm({ ...form, categories: form.categories.includes(key) ? form.categories.filter((k) => k !== key) : [...form.categories, key] });
    clearError('categories');
  }

  async function onSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    const body = {
      ...form,
      year: Number(form.year),
      rating: Number(form.rating),
      genres: form.genres.split(',').map((g) => g.trim()).filter(Boolean),
      cast: form.cast.split(',').map((c) => c.trim()).filter(Boolean),
      director: form.director.trim() || null,
      trailer: form.trailer.trim() || null,
      poster: form.poster.trim() || null,
      backdrop: form.backdrop.trim() || null,
    };
    try {
      const saved = await api(isEdit ? `/admin/titles/${id}` : '/admin/titles', { method: isEdit ? 'PUT' : 'POST', body });
      toast(isEdit ? `Saved “${saved.title}”` : `Added “${saved.title}”`);
      navigate('/admin');
    } catch (err) {
      setErrors(err.fields ?? {});
      toast(err.message, 'error');
      setSaving(false);
    }
  }

  if (notFound) return <NotFound message="That movie doesn't exist." />;
  if (!form) return <p className="status">Loading…</p>;

  // Text input with its label and the server's error message for that field.
  const field = (name, label, props = {}) => (
    <label className={`field ${errors[name] ? 'has-error' : ''}`}>
      <span>{label}</span>
      <input value={form[name]} onChange={set(name)} aria-invalid={Boolean(errors[name])} {...props} />
      {errors[name] && <small className="error">{errors[name]}</small>}
    </label>
  );

  return (
    <main className="page admin">
      <div className="admin-head">
        <h1>{isEdit ? `Edit “${form.title}”` : 'Add movie'}</h1>
        <Link to="/admin" className="btn btn-ghost">← Back to dashboard</Link>
      </div>

      <form className="admin-form panel" onSubmit={onSubmit} noValidate>
        <div className="form-grid">
          {field('title', 'Title', { required: true, maxLength: 120 })}
          {field('genres', 'Genres (comma-separated)', { placeholder: 'Drama, Thriller', required: true })}
          {field('year', 'Release year', { type: 'number', min: 1888, max: new Date().getFullYear() + 2, required: true })}
          {field('duration', 'Duration', { placeholder: '1h 45m', required: true, maxLength: 20 })}
          {field('language', 'Language', { required: true, maxLength: 40 })}
          {field('director', 'Director (optional)', { maxLength: 80 })}
          {field('cast', 'Cast (optional, comma-separated)', { placeholder: 'Leave empty if unknown' })}
          {field('rating', 'Rating (0–10)', { type: 'number', min: 0, max: 10, step: 0.1, required: true })}
          <label className={`field ${errors.maturity ? 'has-error' : ''}`}>
            <span>Maturity rating</span>
            <select value={form.maturity} onChange={set('maturity')}>
              {MATURITY.map((m) => <option key={m}>{m}</option>)}
            </select>
            {errors.maturity && <small className="error">{errors.maturity}</small>}
          </label>
          <label className="field checkbox-field">
            <input type="checkbox" checked={form.featured} onChange={set('featured')} />
            <span>Feature in the homepage banner</span>
          </label>
        </div>

        <label className={`field ${errors.synopsis ? 'has-error' : ''}`}>
          <span>Description</span>
          <textarea rows={4} value={form.synopsis} onChange={set('synopsis')} maxLength={1000} required aria-invalid={Boolean(errors.synopsis)} />
          {errors.synopsis && <small className="error">{errors.synopsis}</small>}
        </label>

        <div className="form-grid">
          {field('video', 'Video URL (MP4 or HLS .m3u8)', { type: 'url', placeholder: 'https://…/movie.m3u8', required: true })}
          {field('trailer', 'Trailer URL (optional)', { type: 'url', placeholder: 'https://…/trailer.mp4' })}
        </div>

        <div className="form-grid">
          <ImageField label="Poster (portrait)" value={form.poster} error={errors.poster} shape="poster"
            onChange={(url) => { setForm((f) => ({ ...f, poster: url })); clearError('poster'); }} />
          <ImageField label="Backdrop (landscape)" value={form.backdrop} error={errors.backdrop} shape="backdrop"
            onChange={(url) => { setForm((f) => ({ ...f, backdrop: url })); clearError('backdrop'); }} />
        </div>

        <fieldset className={`field ${errors.categories ? 'has-error' : ''}`}>
          <legend>Categories (homepage rows)</legend>
          <div className="chips">
            {categories.map((c) => (
              <label key={c.key} className={`chip ${form.categories.includes(c.key) ? 'on' : ''}`}>
                <input type="checkbox" checked={form.categories.includes(c.key)} onChange={() => toggleCategory(c.key)} />
                {c.title}
              </label>
            ))}
            {!categories.length && <span className="muted">No categories yet. Add some on the dashboard.</span>}
          </div>
          {errors.categories && <small className="error">{errors.categories}</small>}
        </fieldset>

        <div className="actions">
          <button className="btn btn-primary" disabled={saving}>{saving ? 'Saving…' : isEdit ? 'Save changes' : 'Add movie'}</button>
          <Link to="/admin" className="btn btn-ghost">Cancel</Link>
        </div>
      </form>
    </main>
  );
}

// Upload an image file or paste an image link; shows a preview.
function ImageField({ label, value, error, shape, onChange }) {
  const [uploading, setUploading] = useState(false);
  const [localError, setLocalError] = useState('');

  async function onFile(e) {
    const file = e.target.files[0];
    e.target.value = ''; // allow choosing the same file again
    if (!file) return;
    // Checked here for a quick message, and again on the server, which is what counts.
    if (!IMAGE_TYPES.includes(file.type)) return setLocalError('Choose a JPEG, PNG or WebP image');
    if (file.size > MAX_IMAGE_BYTES) return setLocalError('Image must be 5 MB or smaller');
    setLocalError('');
    setUploading(true);
    try {
      const { url } = await api('/admin/uploads', { method: 'POST', file });
      onChange(url);
    } catch (err) {
      setLocalError(err.message);
    } finally {
      setUploading(false);
    }
  }

  const message = localError || error;
  return (
    <div className={`field image-field ${message ? 'has-error' : ''}`}>
      <span>{label}</span>
      <div className={`image-preview ${shape}`}>
        {value ? <img src={value} alt={`${label} preview`} /> : <span className="muted small">No image</span>}
      </div>
      <div className="image-actions">
        <label className="btn btn-small btn-secondary">
          {uploading ? 'Uploading…' : 'Upload image'}
          <input type="file" accept={IMAGE_TYPES.join(',')} onChange={onFile} disabled={uploading} hidden />
        </label>
        {value && <button type="button" className="btn btn-small btn-ghost" onClick={() => onChange('')}>Remove</button>}
      </div>
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder="…or paste an image URL" aria-label={`${label} URL`} />
      {message && <small className="error">{message}</small>}
    </div>
  );
}
