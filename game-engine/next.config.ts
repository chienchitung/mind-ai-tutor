import path from "path";
import type { NextConfig } from "next";

const supabaseOrigin = (() => {
  try {
    return process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin : 'https:';
  } catch {
    return 'https:';
  }
})();
const supabaseWsOrigin = supabaseOrigin.replace(/^https:/, 'wss:');
const scriptSource = process.env.NODE_ENV === 'development'
  ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'"
  : "script-src 'self' 'unsafe-inline'";

// digital_games.id of Excel Master in production: where the old gameless Excel URLs now go
const LEGACY_EXCEL_GAME_ID = '0baf6bcc-74e0-4305-b65e-43adf94f4ba3';

const nextConfig: NextConfig = {
  // Note: To ignore ESLint errors during builds, use: next build --no-lint

  // This app lives inside the mind-ai-tutor monorepo as an independently
  // deployed sibling (its own package.json/lockfile, not an npm workspace).
  // Vercel auto-infers outputFileTracingRoot as the outer repo root because
  // it sees mind-ai-tutor's package-lock.json above this directory; if that
  // disagrees with turbopack.root, Next.js resolves the conflict in favor of
  // outputFileTracingRoot, which drags Turbopack's workspace root (and its
  // root-file resolution, e.g. proxy.ts) up to the monorepo root and
  // pulls in mind-ai-tutor's own proxy.ts. Pin both explicitly to this
  // directory so neither gets silently widened.
  outputFileTracingRoot: path.join(__dirname),
  turbopack: {
    root: path.join(__dirname),
  },

  // Lets mindaitutor.com/games/* reverse-proxy to this deployment (see the
  // matching rewrite in the main app's next.config.ts) without its own
  // /_next/* asset paths colliding with the main app's. Every route in this
  // app is now served under /games as a result - app/[gameId] becomes /games/<gameId>.
  basePath: '/games',

  experimental: {
    agentUpgrade: 'security',
  },

  async headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
        {
          key: 'Content-Security-Policy',
          value: [
            "default-src 'self'",
            scriptSource,
            "style-src 'self' 'unsafe-inline'",
            "img-src 'self' data: blob: https:",
            "font-src 'self' data:",
            `connect-src 'self' ${supabaseOrigin} ${supabaseWsOrigin}`,
            "frame-src https:",
            "object-src 'none'",
            "base-uri 'self'",
            "form-action 'self'",
            "frame-ancestors 'none'",
          ].join('; '),
        },
      ],
    }];
  },

  async redirects() {
    return [
      // The original Excel route (/games, /games/lessons/<id>) had no game id and ran on a
      // hard-coded lesson list. Excel Master is now a regular digital game: old links and
      // bookmarks open it instead. Query strings (e.g. ?assignment=) carry over.
      { source: '/', destination: `/${LEGACY_EXCEL_GAME_ID}`, permanent: false },
      { source: '/lessons', destination: `/${LEGACY_EXCEL_GAME_ID}`, permanent: false },
      { source: '/lessons/:id', destination: `/${LEGACY_EXCEL_GAME_ID}/lessons/:id`, permanent: false },
      // This deployment's own pre-basePath URLs
      { source: '/', destination: `/games/${LEGACY_EXCEL_GAME_ID}`, basePath: false, permanent: false },
      { source: '/lessons', destination: `/games/${LEGACY_EXCEL_GAME_ID}`, basePath: false, permanent: false },
      { source: '/lessons/:id', destination: `/games/${LEGACY_EXCEL_GAME_ID}/lessons/:id`, basePath: false, permanent: false },
    ];
  },
};

export default nextConfig;
