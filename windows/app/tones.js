'use strict';
// Single source of truth: the tone list lives in the shared voice engine.
require('./engine/engine.js');
module.exports = globalThis.__voxmaskEngine.TONES.map((t) => ({ id: t.id, name: t.name, hint: t.hint }));
