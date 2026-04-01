/**
 * Tests for scripts/lib/pluginRegistry.js
 *
 * Run with: node tests/lib/pluginRegistry.test.js
 */

'use strict';

const assert = require('assert');

const { addMarketplace, removeMarketplace, getMarketplace, recordInstalledPlugin, getInstalledPlugin, parseInstallSpecifier, deriveUrl } = require('../../scripts/lib/pluginRegistry');

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (err) {
    console.log(`  ✗ ${name}`);
    console.log(`    Error: ${err.message}`);
    failed++;
  }
}

// ---------------------------------------------------------------------------
// deriveUrl
// ---------------------------------------------------------------------------
console.log('\n=== Testing pluginRegistry.js ===\n');

console.log('deriveUrl:');

test('github: prefix maps to https://github.com', () => {
  assert.strictEqual(deriveUrl('github:affaan-m/everything-claude-code'), 'https://github.com/affaan-m/everything-claude-code');
});

test('unknown scheme passes through unchanged', () => {
  assert.strictEqual(deriveUrl('https://example.com/repo'), 'https://example.com/repo');
});

// ---------------------------------------------------------------------------
// parseInstallSpecifier
// ---------------------------------------------------------------------------
console.log('\nparseInstallSpecifier:');

test('parses plugin@marketplace correctly', () => {
  const result = parseInstallSpecifier('everything-claude-code@everything-claude-code');
  assert.strictEqual(result.name, 'everything-claude-code');
  assert.strictEqual(result.marketplace, 'everything-claude-code');
});

test('specifier without @ returns null marketplace', () => {
  const result = parseInstallSpecifier('my-plugin');
  assert.strictEqual(result.name, 'my-plugin');
  assert.strictEqual(result.marketplace, null);
});

test('empty string throws', () => {
  assert.throws(() => parseInstallSpecifier(''), /non-empty string/);
});

test('whitespace-only string throws', () => {
  assert.throws(() => parseInstallSpecifier('   '), /non-empty string/);
});

test('@ at start (empty plugin name) throws', () => {
  assert.throws(() => parseInstallSpecifier('@marketplace'), /plugin name is empty/);
});

test('trailing @ (empty marketplace) throws', () => {
  assert.throws(() => parseInstallSpecifier('my-plugin@'), /marketplace name is empty/);
});

test('multiple @ signs: first @ is the delimiter', () => {
  const result = parseInstallSpecifier('plugin@market@place');
  assert.strictEqual(result.name, 'plugin');
  assert.strictEqual(result.marketplace, 'market@place');
});

// ---------------------------------------------------------------------------
// addMarketplace / removeMarketplace / getMarketplace
// ---------------------------------------------------------------------------
console.log('\nMarketplace registry:');

test('addMarketplace adds an entry', () => {
  const registry = { version: '1', marketplaces: [] };
  const updated = addMarketplace(registry, {
    name: 'test-market',
    source: 'github:owner/repo',
    url: 'https://github.com/owner/repo'
  });
  assert.strictEqual(updated.marketplaces.length, 1);
  assert.strictEqual(updated.marketplaces[0].name, 'test-market');
  assert.strictEqual(updated.marketplaces[0].source, 'github:owner/repo');
});

test('addMarketplace does not mutate the original registry', () => {
  const registry = { version: '1', marketplaces: [] };
  addMarketplace(registry, { name: 'x', source: 'github:a/b' });
  assert.strictEqual(registry.marketplaces.length, 0);
});

test('addMarketplace throws if name already exists', () => {
  const registry = { version: '1', marketplaces: [] };
  const r2 = addMarketplace(registry, { name: 'dup', source: 'github:a/b' });
  assert.throws(() => addMarketplace(r2, { name: 'dup', source: 'github:c/d' }), /already registered/);
});

test('addMarketplace throws if name missing', () => {
  assert.throws(() => addMarketplace({ version: '1', marketplaces: [] }, { source: 'github:a/b' }), /name is required/);
});

test('addMarketplace throws if source missing', () => {
  assert.throws(() => addMarketplace({ version: '1', marketplaces: [] }, { name: 'x' }), /source is required/);
});

test('removeMarketplace removes an entry', () => {
  let registry = { version: '1', marketplaces: [] };
  registry = addMarketplace(registry, { name: 'rm-me', source: 'github:a/b' });
  const updated = removeMarketplace(registry, 'rm-me');
  assert.strictEqual(updated.marketplaces.length, 0);
});

test('removeMarketplace throws if not found', () => {
  assert.throws(() => removeMarketplace({ version: '1', marketplaces: [] }, 'ghost'), /not registered/);
});

test('getMarketplace returns null when not found', () => {
  const result = getMarketplace({ version: '1', marketplaces: [] }, 'missing');
  assert.strictEqual(result, null);
});

test('getMarketplace returns the entry when found', () => {
  let registry = { version: '1', marketplaces: [] };
  registry = addMarketplace(registry, { name: 'found', source: 'github:a/b' });
  const entry = getMarketplace(registry, 'found');
  assert.strictEqual(entry.name, 'found');
});

// ---------------------------------------------------------------------------
// recordInstalledPlugin / getInstalledPlugin
// ---------------------------------------------------------------------------
console.log('\nInstalled plugins registry:');

test('recordInstalledPlugin adds an entry', () => {
  const registry = { version: '1', plugins: [] };
  const updated = recordInstalledPlugin(registry, {
    name: 'my-plugin',
    marketplace: 'my-market',
    version: '1.0.0',
    source: 'github:a/b'
  });
  assert.strictEqual(updated.plugins.length, 1);
  assert.strictEqual(updated.plugins[0].name, 'my-plugin');
});

test('recordInstalledPlugin overwrites existing name+marketplace entry', () => {
  let registry = { version: '1', plugins: [] };
  registry = recordInstalledPlugin(registry, {
    name: 'p',
    marketplace: 'm',
    version: '1.0.0',
    source: 's'
  });
  const updated = recordInstalledPlugin(registry, {
    name: 'p',
    marketplace: 'm',
    version: '2.0.0',
    source: 's'
  });
  assert.strictEqual(updated.plugins.length, 1);
  assert.strictEqual(updated.plugins[0].version, '2.0.0');
});

test('recordInstalledPlugin does not mutate original registry', () => {
  const registry = { version: '1', plugins: [] };
  recordInstalledPlugin(registry, { name: 'x', marketplace: 'm', version: '1.0.0', source: 's' });
  assert.strictEqual(registry.plugins.length, 0);
});

test('recordInstalledPlugin throws if name missing', () => {
  assert.throws(() => recordInstalledPlugin({ version: '1', plugins: [] }, { marketplace: 'm' }), /name is required/);
});

test('recordInstalledPlugin throws if marketplace missing', () => {
  assert.throws(() => recordInstalledPlugin({ version: '1', plugins: [] }, { name: 'p' }), /Marketplace name is required/);
});

test('getInstalledPlugin returns null when not found', () => {
  const result = getInstalledPlugin({ version: '1', plugins: [] }, 'ghost', 'market');
  assert.strictEqual(result, null);
});

test('getInstalledPlugin finds by name and marketplace', () => {
  let registry = { version: '1', plugins: [] };
  registry = recordInstalledPlugin(registry, {
    name: 'everything-claude-code',
    marketplace: 'everything-claude-code',
    version: '1.9.0',
    source: 'github:affaan-m/everything-claude-code'
  });
  const entry = getInstalledPlugin(registry, 'everything-claude-code', 'everything-claude-code');
  assert.ok(entry, 'entry should be found');
  assert.strictEqual(entry.version, '1.9.0');
});

test('getInstalledPlugin without marketplace matches first name match', () => {
  let registry = { version: '1', plugins: [] };
  registry = recordInstalledPlugin(registry, {
    name: 'p',
    marketplace: 'market-a',
    version: '1.0.0',
    source: 's'
  });
  const entry = getInstalledPlugin(registry, 'p');
  assert.ok(entry);
  assert.strictEqual(entry.marketplace, 'market-a');
});

// ---------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------
console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed > 0 ? 1 : 0);
