import { Link } from 'react-router-dom';

export default function NotFound({ message = "We couldn't find that page." }) {
  return (
    <main className="page not-found">
      <h1>Lost your way?</h1>
      <p className="muted">{message}</p>
      <Link to="/" className="btn btn-primary">StreamBox Home</Link>
    </main>
  );
}
