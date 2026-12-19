import { build } from 'esbuild';

await build({
  entryPoints: ['server/engine-entry.ts'],
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node18',
  outfile: 'lib/engine.bundle.mjs',
  legalComments: 'none',
  logLevel: 'info',
});
