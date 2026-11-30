import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        home: 'index.html',
        gallery: 'gallery.html',
      },
    },
  },
});
