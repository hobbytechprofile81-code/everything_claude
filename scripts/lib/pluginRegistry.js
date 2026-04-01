'use strict';

/**
 * Plugin registry: read/write helpers for .claude-plugin/marketplaces.json
 * and .claude-plugin/installed-plugins.json.
 *
 * All mutations return a new copy — callers are responsible for persisting
 * via saveMarketplaces() / saveInstalledPlugins().
 */

const fs = require('fs');
const path = require('path');

const MARKETPLACES_FILE = '.claude-plugin/marketplaces.json';
const INSTALLED_PLUGINS_FILE = '.claude-plugin/installed-plugins.json';

// Repo root is two levels above scripts/lib/ (scripts/lib/ -> scripts/ -> repo root).
// This assumption holds as long as the file lives at scripts/lib/pluginRegistry.js
// inside a cloned copy of the repository. Do not symlink or relocate this file.
const REPO_ROOT = path.resolve(__dirname, '..', '..');

/**
 * Resolve an absolute path relative to the plugin repo root.
 * @param {string} relPath
 * @returns {string}
 */
function eccPath(relPath) {
  return path.join(REPO_ROOT, relPath);
}

// ---------------------------------------------------------------------------
// Marketplace registry
// ---------------------------------------------------------------------------

/**
 * Load the marketplaces registry, or return an empty one if missing.
 * @returns {{ version: string, marketplaces: Array<object> }}
 */
function loadMarketplaces() {
  const filePath = eccPath(MARKETPLACES_FILE);

  if (!fs.existsSync(filePath)) {
    return { version: '1', marketplaces: [] };
  }

  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw);

    if (!parsed || typeof parsed !== 'object') {
      return { version: '1', marketplaces: [] };
    }

    return {
      version: parsed.version || '1',
      marketplaces: Array.isArray(parsed.marketplaces) ? parsed.marketplaces : [],
    };
  } catch {
    return { version: '1', marketplaces: [] };
  }
}

/**
 * Persist the marketplaces registry to disk.
 * @param {{ version: string, marketplaces: Array<object> }} registry
 */
function saveMarketplaces(registry) {
  const filePath = eccPath(MARKETPLACES_FILE);
  const dirPath = path.dirname(filePath);

  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }

  fs.writeFileSync(filePath, JSON.stringify(registry, null, 2) + '\n', 'utf8');
}

/**
 * Add a marketplace entry.  Throws if the name is already registered.
 * @param {{ version: string, marketplaces: Array<object> }} registry
 * @param {{ name: string, source: string, url: string }} entry
 * @returns {{ version: string, marketplaces: Array<object> }}
 */
function addMarketplace(registry, entry) {
  const { name, source, url } = entry;

  if (!name || typeof name !== 'string') {
    throw new Error('Marketplace name is required');
  }

  if (!source || typeof source !== 'string') {
    throw new Error('Marketplace source is required (e.g. github:owner/repo)');
  }

  const existing = registry.marketplaces.find(m => m.name === name);

  if (existing) {
    throw new Error(`Marketplace "${name}" is already registered (source: ${existing.source})`);
  }

  const newEntry = {
    name,
    source,
    url: url || deriveUrl(source),
    manifestPath: '.claude-plugin/marketplace.json',
    addedAt: new Date().toISOString(),
  };

  return {
    ...registry,
    marketplaces: [...registry.marketplaces, newEntry],
  };
}

/**
 * Remove a marketplace entry by name.  Throws if not found.
 * @param {{ version: string, marketplaces: Array<object> }} registry
 * @param {string} name
 * @returns {{ version: string, marketplaces: Array<object> }}
 */
function removeMarketplace(registry, name) {
  const index = registry.marketplaces.findIndex(m => m.name === name);

  if (index === -1) {
    throw new Error(`Marketplace "${name}" is not registered`);
  }

  return {
    ...registry,
    marketplaces: registry.marketplaces.filter((_, i) => i !== index),
  };
}

/**
 * Look up a marketplace by name.  Returns null if not found.
 * @param {{ version: string, marketplaces: Array<object> }} registry
 * @param {string} name
 * @returns {object|null}
 */
function getMarketplace(registry, name) {
  return registry.marketplaces.find(m => m.name === name) || null;
}

// ---------------------------------------------------------------------------
// Installed-plugins registry
// ---------------------------------------------------------------------------

/**
 * Load the installed-plugins registry, or return an empty one if missing.
 * @returns {{ version: string, plugins: Array<object> }}
 */
function loadInstalledPlugins() {
  const filePath = eccPath(INSTALLED_PLUGINS_FILE);

  if (!fs.existsSync(filePath)) {
    return { version: '1', plugins: [] };
  }

  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw);

    if (!parsed || typeof parsed !== 'object') {
      return { version: '1', plugins: [] };
    }

    return {
      version: parsed.version || '1',
      plugins: Array.isArray(parsed.plugins) ? parsed.plugins : [],
    };
  } catch {
    return { version: '1', plugins: [] };
  }
}

/**
 * Persist the installed-plugins registry to disk.
 * @param {{ version: string, plugins: Array<object> }} registry
 */
function saveInstalledPlugins(registry) {
  const filePath = eccPath(INSTALLED_PLUGINS_FILE);
  const dirPath = path.dirname(filePath);

  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }

  fs.writeFileSync(filePath, JSON.stringify(registry, null, 2) + '\n', 'utf8');
}

/**
 * Record a plugin installation.  Overwrites any existing entry with the same
 * name+marketplace combination.
 * @param {{ version: string, plugins: Array<object> }} registry
 * @param {{ name: string, marketplace: string, version: string, source: string }} entry
 * @returns {{ version: string, plugins: Array<object> }}
 */
function recordInstalledPlugin(registry, entry) {
  const { name, marketplace, version, source } = entry;

  if (!name || typeof name !== 'string') {
    throw new Error('Plugin name is required');
  }

  if (!marketplace || typeof marketplace !== 'string') {
    throw new Error('Marketplace name is required');
  }

  const filtered = registry.plugins.filter(
    p => !(p.name === name && p.marketplace === marketplace)
  );

  const newEntry = {
    name,
    marketplace,
    version: version || 'unknown',
    source: source || '',
    installedAt: new Date().toISOString(),
  };

  return {
    ...registry,
    plugins: [...filtered, newEntry],
  };
}

/**
 * Look up an installed plugin.  Returns null if not found.
 * @param {{ version: string, plugins: Array<object> }} registry
 * @param {string} name
 * @param {string} [marketplace]
 * @returns {object|null}
 */
function getInstalledPlugin(registry, name, marketplace) {
  return (
    registry.plugins.find(
      p => p.name === name && (marketplace ? p.marketplace === marketplace : true)
    ) || null
  );
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Derive a browser URL from a shorthand source string.
 * Supports: github:owner/repo
 * @param {string} source
 * @returns {string}
 */
function deriveUrl(source) {
  if (source.startsWith('github:')) {
    return `https://github.com/${source.slice('github:'.length)}`;
  }

  return source;
}

/**
 * Parse a "plugin@marketplace" install specifier.
 * @param {string} specifier  e.g. "everything-claude-code@everything-claude-code"
 * @returns {{ name: string, marketplace: string|null }}
 */
function parseInstallSpecifier(specifier) {
  if (!specifier || typeof specifier !== 'string') {
    throw new Error('Install specifier must be a non-empty string');
  }

  const atIndex = specifier.indexOf('@');

  if (atIndex === -1) {
    return { name: specifier.trim(), marketplace: null };
  }

  const name = specifier.slice(0, atIndex).trim();
  const marketplace = specifier.slice(atIndex + 1).trim();

  if (!name) {
    throw new Error(`Invalid install specifier "${specifier}": plugin name is empty`);
  }

  return { name, marketplace: marketplace || null };
}

module.exports = {
  loadMarketplaces,
  saveMarketplaces,
  addMarketplace,
  removeMarketplace,
  getMarketplace,
  loadInstalledPlugins,
  saveInstalledPlugins,
  recordInstalledPlugin,
  getInstalledPlugin,
  parseInstallSpecifier,
  deriveUrl,
  // exposed for testing
  MARKETPLACES_FILE,
  INSTALLED_PLUGINS_FILE,
};
