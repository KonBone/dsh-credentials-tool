import { defineConfig } from 'tsdown'

/** Host and browser bundles built from the tsc output in `lib/types`. */
export default defineConfig([
  {
    name: '@konbone/dsh-credentials-tool',
    entry: ['lib/types/index.js'],
    outDir: 'lib',
    format: ['esm'],
    platform: 'node',
    target: 'es2024',
    dts: false,
    clean: false,
    fixedExtension: false,
    deps: { neverBundle: [/^@deepseek-ai\//] },
  },
  {
    name: '@konbone/dsh-credentials-tool/client',
    entry: { client: 'lib/types/client/index.js' },
    outDir: 'lib',
    format: ['esm'],
    platform: 'browser',
    target: 'es2024',
    dts: false,
    clean: false,
    fixedExtension: false,
  },
])
