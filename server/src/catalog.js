// SEED DATA ONLY. On first start, db.js copies these titles and categories into the
// database (data/db.json). After that, the database is the source of truth and the
// admin dashboard edits it; changing this file no longer affects an existing database.
//
// Content is legal to use:
// - The four Blender Foundation open movies (Tears of Steel, Sintel, Big Buck Bunny,
//   Elephants Dream) and their artwork are Creative Commons licensed; see docs/CREDITS.md.
// - HLS streams are public test streams published for video developers. The Mux streams
//   are the real films in several qualities; Apple's "bipbop" stream adds subtitles and
//   alternate audio tracks so the player's menus can be demonstrated.
// - Other titles are fictional and use short demo clips.
// Ratings are sample "StreamBox ratings" an admin can edit, not IMDb scores.

const STREAMS = {
  bigBuckBunny: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8', // 5 qualities, 184p-1080p
  tearsOfSteel: 'https://test-streams.mux.dev/tos_ismc/main.m3u8', // qualities + subtitles
  bipbop: 'https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8', // subtitles + audio tracks
};
const CLIPS = {
  bunny: 'https://test-videos.co.uk/vids/bigbuckbunny/mp4/h264/720/Big_Buck_Bunny_720_10s_5MB.mp4',
  sintel: 'https://test-videos.co.uk/vids/sintel/mp4/h264/720/Sintel_720_10s_5MB.mp4',
  jellyfish: 'https://test-videos.co.uk/vids/jellyfish/mp4/h264/720/Jellyfish_720_10s_5MB.mp4',
  sintelTrailer: 'https://download.blender.org/durian/trailer/sintel_trailer-720p.mp4',
};

export const seedCategories = [
  { key: 'action', title: 'Action & Adventure' },
  { key: 'scifi', title: 'Sci-Fi & Fantasy' },
  { key: 'comedy', title: 'Comedies' },
  { key: 'docs', title: 'Documentaries' },
];

// director/cast are only filled where verified (Wikipedia infoboxes, checked 2026-12); the
// fictional demo titles have none, and the UI hides empty fields instead of guessing.
const base = { poster: null, backdrop: null, trailer: null, featured: false, language: 'English', director: null, cast: [] };

export const seedTitles = [
  { ...base, id: 'tears-of-steel', title: 'Tears of Steel', director: 'Ian Hubert', cast: ['Derek de Lint', 'Sergio Hasselbaink', 'Rogier Schippers', 'Vanja Rukavina', 'Denise Rebergen', 'Jody Bhe', 'Chris Haley'],
    year: 2012, maturity: '13+', duration: '12m', rating: 7.4,
    genres: ['Sci-Fi', 'Action'], categories: ['scifi', 'action'], colors: ['#1d3557', '#e63946'], featured: true,
    poster: '/images/tears-of-steel-poster.png', backdrop: '/images/tears-of-steel-backdrop.jpg',
    video: STREAMS.tearsOfSteel, addedAt: '2026-11-28T10:00:00.000Z',
    synopsis: 'A group of warriors and scientists gather at the Oude Kerk in Amsterdam to stage a crucial event from the past, in a desperate attempt to rescue the world from destructive robots.' },
  { ...base, id: 'sintel', title: 'Sintel', director: 'Colin Levy', cast: ['Halina Reijn', 'Thom Hoffman'],
    year: 2010, maturity: '13+', duration: '15m', rating: 8.1,
    genres: ['Fantasy', 'Adventure'], categories: ['scifi', 'action'], colors: ['#2a9d8f', '#264653'], featured: true,
    poster: '/images/sintel-poster.jpg', backdrop: '/images/sintel-backdrop.jpg',
    video: CLIPS.sintelTrailer, trailer: CLIPS.sintel, addedAt: '2026-11-20T10:00:00.000Z',
    synopsis: 'A lonely young woman searches the wilderness for the baby dragon she once rescued and raised.' },
  { ...base, id: 'big-buck-bunny', title: 'Big Buck Bunny', director: 'Sacha Goedegebure', cast: [],
    year: 2008, maturity: 'All', duration: '10m', rating: 7.6,
    language: 'No dialogue', genres: ['Comedy', 'Animation'], categories: ['comedy'], colors: ['#f4a261', '#e76f51'], featured: true,
    poster: '/images/big-buck-bunny-poster.jpg', backdrop: '/images/big-buck-bunny-backdrop.jpg',
    video: STREAMS.bigBuckBunny, trailer: CLIPS.bunny, addedAt: '2026-11-25T10:00:00.000Z',
    synopsis: 'A giant, gentle rabbit is pushed too far by three bullying rodents and plots a hilarious revenge.' },
  { ...base, id: 'elephants-dream', title: 'Elephants Dream', director: 'Bassam Kurdali', cast: ['Cas Jansen', 'Tygo Gernandt'],
    year: 2006, maturity: '13+', duration: '9m', rating: 6.9,
    genres: ['Sci-Fi', 'Mystery'], categories: ['scifi'], colors: ['#6d597a', '#355070'],
    poster: '/images/elephants-dream-poster.jpg', backdrop: '/images/elephants-dream-backdrop.jpg',
    video: STREAMS.bipbop, addedAt: '2026-11-10T10:00:00.000Z',
    synopsis: 'Two men explore a vast, surreal machine whose rooms seem to rearrange themselves around them.' },
  { ...base, id: 'blazes', title: 'For Bigger Blazes', year: 2013, maturity: '7+', duration: '1m', rating: 6.2,
    genres: ['Action'], categories: ['action'], colors: ['#d00000', '#370617'],
    video: CLIPS.sintel, addedAt: '2026-10-02T10:00:00.000Z', synopsis: 'A burst of fire, speed and spectacle in under a minute.' },
  { ...base, id: 'escapes', title: 'For Bigger Escapes', year: 2013, maturity: '7+', duration: '1m', rating: 6.8,
    language: 'No dialogue', genres: ['Adventure', 'Documentary'], categories: ['docs', 'action'], colors: ['#0077b6', '#03045e'],
    video: CLIPS.jellyfish, addedAt: '2026-10-12T10:00:00.000Z', synopsis: 'Breathtaking places you have always wanted to run away to.' },
  { ...base, id: 'fun', title: 'For Bigger Fun', year: 2013, maturity: 'All', duration: '1m', rating: 5.9,
    genres: ['Comedy'], categories: ['comedy'], colors: ['#ffb703', '#fb8500'],
    video: CLIPS.bunny, addedAt: '2026-09-18T10:00:00.000Z', synopsis: 'Big laughs, small screen, no excuses.' },
  { ...base, id: 'joyrides', title: 'For Bigger Joyrides', year: 2013, maturity: '7+', duration: '1m', rating: 6.4,
    genres: ['Action', 'Comedy'], categories: ['action', 'comedy'], colors: ['#8338ec', '#3a0ca3'],
    video: CLIPS.bunny, addedAt: '2026-11-02T10:00:00.000Z', synopsis: 'Strap in for the shortest, wildest ride of the year.' },
  { ...base, id: 'meltdowns', title: 'For Bigger Meltdowns', year: 2013, maturity: '7+', duration: '1m', rating: 6.0,
    genres: ['Comedy', 'Drama'], categories: ['comedy'], colors: ['#ef476f', '#7b2cbf'],
    video: CLIPS.bunny, addedAt: '2026-09-05T10:00:00.000Z', synopsis: 'When everything goes wrong at once, you might as well watch it in HD.' },
  { ...base, id: 'subaru', title: 'Off the Road', year: 2014, maturity: 'All', duration: '9m', rating: 6.6,
    language: 'No dialogue', genres: ['Documentary'], categories: ['docs'], colors: ['#606c38', '#283618'],
    video: CLIPS.jellyfish, addedAt: '2026-08-21T10:00:00.000Z', synopsis: 'One car, city streets and muddy back roads: a short documentary of the drive.' },
  { ...base, id: 'volkswagen', title: 'The Road Trip', year: 2015, maturity: 'All', duration: '1m', rating: 6.3,
    language: 'No dialogue', genres: ['Documentary', 'Adventure'], categories: ['docs'], colors: ['#457b9d', '#1d3557'],
    video: CLIPS.jellyfish, addedAt: '2026-10-25T10:00:00.000Z', synopsis: 'A quick spin through the open road and what makes driving fun.' },
  { ...base, id: 'we-are-going-on-bullrun', title: 'Bullrun', year: 2013, maturity: '13+', duration: '1m', rating: 7.0,
    genres: ['Action', 'Documentary'], categories: ['action', 'docs'], colors: ['#14213d', '#fca311'],
    video: CLIPS.sintel, addedAt: '2026-11-15T10:00:00.000Z', synopsis: 'A cross-country rally of supercars, friends and very little sleep.' },
];
