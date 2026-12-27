import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  site: 'https://andremele.dev',
  output: 'static',
  vite: {
    plugins: [tailwindcss()],
  },
});
