import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/** Seconds the handwriting takes. "Anonymous" fades in after it, timed in index.html, for 1.25s in all. */
const HANDWRITING = 0.95;
const EXPORTED = 1.5; // seconds it takes in loader/annotations.svg

/**
 * The handwriting is exported with SVG's own animation, whose clock doesn't start until the whole page
 * has loaded: too late for a loading screen. This rewrites it as CSS animation, which starts at once.
 */
function animateWithCss(svg: string) {
  const attribute = (tag: string, name: string) => new RegExp(` ${name}="([^"]*)"`).exec(tag)?.[1] ?? '';

  const time = (value: string) => `${+((parseFloat(value) * HANDWRITING) / EXPORTED).toFixed(4)}s`;

  const out = svg.replace(
    /<(path|ellipse)\b([^>]*)>\s*<(animate|set)\b([^>]*?)\/>\s*<\/\1>/g,
    (_all, shape: string, own: string, kind: string, motion: string) => {
      const delay = time(attribute(motion, 'begin') || '0s');
      if (kind === 'set') return `<${shape}${own} style="animation:loader-show 1ms ${delay} forwards"/>`;
      const curve = attribute(motion, 'keySplines').split(' ').join(',');
      const to = attribute(motion, 'values').split(';')[1];
      const run = `loader-draw ${time(attribute(motion, 'dur'))} cubic-bezier(${curve}) ${delay} forwards`;
      return `<${shape}${own} style="--to:${to};animation:${run}"/>`;
    },
  );
  if (/<(animate|set)\b/.test(out)) throw new Error('loader/annotations.svg has animation this can’t convert.');
  return out;
}

/**
 * Puts the handwriting straight into index.html, so it can play before any script has arrived.
 * To redraw it (Parisienne, 1.5 seconds):
 *   npx tegaki@1.1.0 "Annotations" --font parisienne --mode once --stagger 70% --speed 6.24 --color currentColor -o loader/annotations.svg
 */
const inlineLoader = () => ({
  name: 'inline-loader',
  transformIndexHtml: (html: string) =>
    html.replace('<!--annotations-svg-->', () =>
      animateWithCss(fs.readFileSync(path.resolve(__dirname, 'loader/annotations.svg'), 'utf8')).replace(
        '<svg ',
        '<svg aria-hidden="true" ',
      ),
    ),
});

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    inlineLoader(),
    react({
      babel: {
        plugins: [['babel-plugin-react-compiler']],
      },
    }),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        // The book is over half the download and rarely changes, so browsers can keep it cached across deploys.
        manualChunks: { book: ['./src/bigBook.json'] },
      },
    },
  },
});
