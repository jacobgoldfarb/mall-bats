import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

export default defineConfig(({ mode }) => ({
  base: './',
  define: {
    // In-game dev panel: on for `vite` dev, Vercel preview deploys, or DEV_TOOLS=1. Off for prod web + Electron builds.
    __DEV_TOOLS__: JSON.stringify(mode === 'development' || process.env.VERCEL_ENV === 'preview' || process.env.DEV_TOOLS === '1'),
  },
  plugins: [preact(), {
    name: 'art-review',
    apply: 'serve',
    configureServer(server) {
      const jobs = new Map<string, string>();
      // Keep existing local review bookmarks working.
      server.middlewares.use((req, _res, next) => {
        req.url = req.url?.replace(/^\/art-review\.html(?=\?|$)/, '/art/review.html');
        next();
      });
      // Keep the Node image pipeline out of game builds and load it only on review requests.
      server.middlewares.use('/__art', async (req, res, next) => {
        try {
          const { reviewRequest } = await server.ssrLoadModule('/scripts/art/review.ts');
          await reviewRequest(req, res, jobs);
        } catch (error) {
          next(error);
        }
      });
    },
  }],
  build: {
    outDir: 'dist',
    target: 'es2022',
    assetsInlineLimit: 0,
    // Keep the sprite catalogue cacheable across gameplay-only releases.
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: 'sprites', test: /\/src\/(?:assets\/sprites\/|render\/sprites\.ts$)/ }],
        },
      },
    },
  },
}));
