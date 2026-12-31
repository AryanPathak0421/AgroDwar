import { defineConfig } from 'vite';

export default defineConfig({
  base: '/admin/',
  // The app's own photos and fonts are used from ../src and ../android.
  server: { fs: { allow: ['..'] }, proxy: { '/v1': 'http://localhost:4000', '/photos': 'http://localhost:4000' } },
  build: { assetsInlineLimit: 0 },
});
