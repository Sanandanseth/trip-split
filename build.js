require('fs').writeFileSync(
  'config.js',
  `window.CONFIG=${JSON.stringify({ url: process.env.SUPABASE_URL, key: process.env.SUPABASE_ANON_KEY })};`,
);
