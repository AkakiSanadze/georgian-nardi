// Entry point bundled by scripts/build-engine-bundle.mjs for the Vercel API function.
// Node ESM on Vercel cannot resolve the engine's extensionless TS imports, so the
// engine is pre-bundled into a single self-contained lib/engine.bundle.mjs.
export { chooseBestMoveSequence } from '../src/engine/ai';
export { generateLegalTurnSequences } from '../src/engine/rules';
