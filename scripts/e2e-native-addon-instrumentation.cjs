/**
 * Preload for the isolated G3 native-gate e2e (test tooling only).
 *
 * It does three things, all before `modeling-server` starts:
 *  1. Loads the native addon given by `N3C_NATIVE_ADDON_PATH` and installs it
 *     as the process' only `@bentley/imodeljs-native` library, so an isolated
 *     MS can run against a pre-handshake addon without editing the workspace
 *     or any product file.
 *  2. Records the addon's PSBRep handshake export shape and values into
 *     `N3C_NATIVE_COUNTER_FILE`, so the Playwright spec can prove which addon
 *     was actually loaded (missing API vs. 2/38) instead of assuming it.
 *  3. Wraps the native BRep dispatch methods on `DgnDb.prototype` with
 *     counters. A "zero native dispatch" assertion is therefore measured at
 *     the real addon boundary, not inferred from the public result.
 *
 * Both env vars are required. No path, token or native build evidence is
 * checked in; the caller supplies the addon path for one isolated run.
 *
 * Usage (inside modeling-server, with its normal env already set):
 *   node --require <this file> dist/main.js
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

function fail(message) {
  console.error(`[n3c-instrumentation] ${message}`);
  process.exit(1);
}

const addonPath = process.env.N3C_NATIVE_ADDON_PATH;
const counterFile = process.env.N3C_NATIVE_COUNTER_FILE;
if (!addonPath) fail('N3C_NATIVE_ADDON_PATH is required');
if (!counterFile) fail('N3C_NATIVE_COUNTER_FILE is required');
if (!path.isAbsolute(addonPath)) fail('N3C_NATIVE_ADDON_PATH must be absolute');
if (!path.isAbsolute(counterFile)) fail('N3C_NATIVE_COUNTER_FILE must be absolute');

let addon;
try {
  addon = require(addonPath);
} catch (error) {
  fail(`failed to require the native addon: ${error && error.message ? error.message : String(error)}`);
}

// Install the requested addon into the module instance core-backend resolves.
// modeling-server does not depend on @bentley/imodeljs-native directly; the
// package is reached through @itwin/core-backend, so resolve the same way.
let nativePackagePath;
try {
  const coreBackend = require.resolve('@itwin/core-backend', { paths: [process.cwd()] });
  nativePackagePath = require.resolve('@bentley/imodeljs-native', { paths: [path.dirname(coreBackend)] });
} catch (error) {
  fail(`failed to resolve @bentley/imodeljs-native through @itwin/core-backend from ${process.cwd()}: ${error && error.message ? error.message : String(error)}`);
}
const nativePackage = require(nativePackagePath);
if (!nativePackage.NativeLibrary || typeof nativePackage.NativeLibrary.load !== 'function') {
  fail('@bentley/imodeljs-native did not expose NativeLibrary.load');
}
nativePackage.NativeLibrary._nativeLib = addon;

function textOrNull(value) {
  try {
    return typeof value === 'function' ? value() : null;
  } catch (error) {
    return `throw:${error && error.message ? error.message : String(error)}`;
  }
}

const calls = Object.create(null);
for (const method of [
  'createBRepGeometry',
  'processGeometryStream',
  'elementGeometryCacheOperation',
  'updateElementGeometryCache',
  'getMassProperties',
  'generateElementGraphics',
  'simplifyElementGeometry',
]) {
  calls[method] = 0;
}

const state = {
  instrumented: true,
  handshakeApi: {
    getPSBRepInterfaceVersion: typeof addon.getPSBRepInterfaceVersion,
    getPSBRepOperationCount: typeof addon.getPSBRepOperationCount,
    isPSBRepCompatible: typeof addon.isPSBRepCompatible,
    interfaceVersion: textOrNull(addon.getPSBRepInterfaceVersion),
    operationCount: textOrNull(addon.getPSBRepOperationCount),
  },
  calls,
  updatedAt: new Date().toISOString(),
};

function flush() {
  state.updatedAt = new Date().toISOString();
  try {
    fs.writeFileSync(counterFile, JSON.stringify(state, null, 2), 'utf8');
  } catch (error) {
    // Never let evidence I/O break the isolated MS. The spec fails if the
    // file is missing or stale, so a silent write failure is not a fake pass.
    console.error(`[n3c-instrumentation] counter write failed: ${error && error.message ? error.message : String(error)}`);
  }
}

const OriginalDgnDb = addon.DgnDb;
if (!OriginalDgnDb || !OriginalDgnDb.prototype) fail('native addon did not expose DgnDb.prototype');
for (const method of Object.keys(calls)) {
  if (typeof OriginalDgnDb.prototype[method] !== 'function') {
    fail(`native addon DgnDb.prototype.${method} is not a function`);
  }
}

function instrumentInstance(instance) {
  for (const method of Object.keys(calls)) {
    const original = OriginalDgnDb.prototype[method];
    Object.defineProperty(instance, method, {
      configurable: true,
      enumerable: false,
      writable: true,
      value: function countedNativeCall(...args) {
        calls[method] += 1;
        flush();
        return original.apply(this, args);
      },
    });
  }
  return instance;
}

// N-API prototypes are non-configurable/non-writable, so instrument per
// instance. core-backend always constructs DgnDb via
// `new IModelNative.platform.DgnDb()`, which is this exported constructor.
function InstrumentedDgnDb(...args) {
  return instrumentInstance(Reflect.construct(OriginalDgnDb, args));
}
InstrumentedDgnDb.prototype = OriginalDgnDb.prototype;
Object.setPrototypeOf(InstrumentedDgnDb, OriginalDgnDb);
for (const key of Object.getOwnPropertyNames(OriginalDgnDb)) {
  if (['length', 'name', 'prototype'].includes(key) || Object.prototype.hasOwnProperty.call(InstrumentedDgnDb, key))
    continue;
  Object.defineProperty(InstrumentedDgnDb, key, Object.getOwnPropertyDescriptor(OriginalDgnDb, key));
}
Object.defineProperty(addon, 'DgnDb', {
  configurable: true,
  enumerable: true,
  writable: true,
  value: InstrumentedDgnDb,
});

flush();
process.on('exit', flush);
process.on('SIGINT', () => { flush(); process.exit(130); });
process.on('SIGTERM', () => { flush(); process.exit(143); });
process.on('uncaughtException', (error) => {
  console.error('[n3c-instrumentation] uncaughtException', error);
  flush();
  process.exit(1);
});

console.log(`[n3c-instrumentation] addon loaded; handshake=${JSON.stringify(state.handshakeApi)}; counter=${counterFile}`);
