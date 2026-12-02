import { AVATARS } from '../avatars.js';

// A square profile picture: the chosen colour with the first letter of the name.
export default function Avatar({ name = '?', avatar = 'blue', size = 32 }) {
  const [from, to] = AVATARS[avatar] ?? AVATARS.blue;
  return (
    <span
      className="avatar"
      aria-hidden="true"
      style={{ width: size, height: size, fontSize: size * 0.45, background: `linear-gradient(135deg, ${from}, ${to})` }}
    >
      {name.trim()[0]?.toUpperCase() ?? '?'}
    </span>
  );
}
