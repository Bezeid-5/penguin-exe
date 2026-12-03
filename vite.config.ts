import { defineConfig } from 'vite';

// Two builds:
//  - default: the demo site (index.html) -> dist/
//  - `--mode lib`: the drop-in engine for the main-challenge app -> dist-lib/
//    (penguin-exe.es.js for bundlers, penguin-exe.iife.js for a plain <script> tag,
//     exposing window.PenguinExe). CSS is inlined, so it is a single file.
export default defineConfig(({ mode }) => {
  if (mode === 'lib') {
    return {
      publicDir: false,
      build: {
        outDir: 'dist-lib',
        emptyOutDir: true,
        lib: {
          entry: 'src/index.ts',
          name: 'PenguinExe',
          formats: ['es', 'iife'],
          fileName: (format) => `penguin-exe.${format}.js`,
        },
      },
    };
  }

  return {
    build: {
      outDir: 'dist',
    },
  };
});
