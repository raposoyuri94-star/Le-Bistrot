import { defineConfig } from 'vite';

export default defineConfig({
  base: '/Le-Bistrot/',
  build: {
    rollupOptions: {
      input: {
        staff: 'staff.html',
        home: 'index.html',
        gallery: 'gallery.html',
        story: 'historia.html',
        privacy: 'privacidade.html',
        terms: 'condicoes.html',
      },
    },
  },
});
