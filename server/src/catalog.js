// The movie/show catalog. In a real product this lives in a database and is managed
// through an admin panel; here it's static data so you can focus on the app's flow.
// Videos are short, freely available demo clips used as stand-ins for real content,
// so several titles share the same clip. Swap in your own URLs (e.g. files on S3/Cloudinary).
const CLIPS = {
  bunny: 'https://test-videos.co.uk/vids/bigbuckbunny/mp4/h264/720/Big_Buck_Bunny_720_10s_5MB.mp4',
  sintel: 'https://test-videos.co.uk/vids/sintel/mp4/h264/720/Sintel_720_10s_5MB.mp4',
  jellyfish: 'https://test-videos.co.uk/vids/jellyfish/mp4/h264/720/Jellyfish_720_10s_5MB.mp4',
  sintelTrailer: 'https://download.blender.org/durian/trailer/sintel_trailer-720p.mp4',
};

export const ROWS = [
  { key: 'trending', title: 'Trending Now' },
  { key: 'action', title: 'Action & Adventure' },
  { key: 'scifi', title: 'Sci-Fi & Fantasy' },
  { key: 'comedy', title: 'Comedies' },
  { key: 'docs', title: 'Documentaries' },
];

export const catalog = [
  { id: 'tears-of-steel', title: 'Tears of Steel', year: 2012, maturity: '13+', duration: '12m', genres: ['Sci-Fi', 'Action'], colors: ['#1d3557', '#e63946'], featured: true, rows: ['trending', 'scifi', 'action'], video: CLIPS.sintelTrailer, synopsis: 'A group of warriors and scientists gather at the Oude Kerk in Amsterdam to stage a crucial event from the past, in a desperate attempt to rescue the world from destructive robots.' },
  { id: 'sintel', title: 'Sintel', year: 2010, maturity: '13+', duration: '15m', genres: ['Fantasy', 'Adventure'], colors: ['#2a9d8f', '#264653'], rows: ['trending', 'scifi', 'action'], video: CLIPS.sintel, synopsis: 'A lonely young woman searches the wilderness for the baby dragon she once rescued and raised.' },
  { id: 'big-buck-bunny', title: 'Big Buck Bunny', year: 2008, maturity: 'All', duration: '10m', genres: ['Comedy', 'Animation'], colors: ['#f4a261', '#e76f51'], rows: ['trending', 'comedy'], video: CLIPS.bunny, synopsis: 'A giant, gentle rabbit is pushed too far by three bullying rodents and plots a hilarious revenge.' },
  { id: 'elephants-dream', title: 'Elephants Dream', year: 2006, maturity: '13+', duration: '11m', genres: ['Sci-Fi', 'Mystery'], colors: ['#6d597a', '#355070'], rows: ['scifi'], video: CLIPS.jellyfish, synopsis: 'Two men explore a vast, surreal machine whose rooms seem to rearrange themselves around them.' },
  { id: 'blazes', title: 'For Bigger Blazes', year: 2013, maturity: '7+', duration: '1m', genres: ['Action'], colors: ['#d00000', '#370617'], rows: ['action', 'trending'], video: CLIPS.sintel, synopsis: 'A burst of fire, speed and spectacle in under a minute.' },
  { id: 'escapes', title: 'For Bigger Escapes', year: 2013, maturity: '7+', duration: '1m', genres: ['Adventure', 'Documentary'], colors: ['#0077b6', '#03045e'], rows: ['docs', 'action'], video: CLIPS.jellyfish, synopsis: 'Breathtaking places you have always wanted to run away to.' },
  { id: 'fun', title: 'For Bigger Fun', year: 2013, maturity: 'All', duration: '1m', genres: ['Comedy'], colors: ['#ffb703', '#fb8500'], rows: ['comedy'], video: CLIPS.bunny, synopsis: 'Big laughs, small screen, no excuses.' },
  { id: 'joyrides', title: 'For Bigger Joyrides', year: 2013, maturity: '7+', duration: '1m', genres: ['Action', 'Comedy'], colors: ['#8338ec', '#3a0ca3'], rows: ['action', 'comedy'], video: CLIPS.sintelTrailer, synopsis: 'Strap in for the shortest, wildest ride of the year.' },
  { id: 'meltdowns', title: 'For Bigger Meltdowns', year: 2013, maturity: '7+', duration: '1m', genres: ['Comedy', 'Drama'], colors: ['#ef476f', '#7b2cbf'], rows: ['comedy', 'trending'], video: CLIPS.bunny, synopsis: 'When everything goes wrong at once, you might as well watch it in HD.' },
  { id: 'subaru', title: 'Off the Road', year: 2014, maturity: 'All', duration: '9m', genres: ['Documentary'], colors: ['#606c38', '#283618'], rows: ['docs'], video: CLIPS.jellyfish, synopsis: 'One car, city streets and muddy back roads: a short documentary of the drive.' },
  { id: 'volkswagen', title: 'The Road Trip', year: 2015, maturity: 'All', duration: '1m', genres: ['Documentary', 'Adventure'], colors: ['#457b9d', '#1d3557'], rows: ['docs'], video: CLIPS.jellyfish, synopsis: 'A quick spin through the open road and what makes driving fun.' },
  { id: 'we-are-going-on-bullrun', title: 'Bullrun', year: 2013, maturity: '13+', duration: '1m', genres: ['Action', 'Documentary'], colors: ['#14213d', '#fca311'], rows: ['action', 'docs'], video: CLIPS.sintelTrailer, synopsis: 'A cross-country rally of supercars, friends and very little sleep.' },
];

// What we send in lists: everything except the video URL (that needs a login, see /play).
export const summary = ({ video, rows, ...rest }) => rest;
