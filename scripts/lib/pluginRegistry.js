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
const DEFAULT_MANIFEST_PATH = '.claude-plugin/marketplace.json';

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

/**
 * Read and parse a JSON registry file.
 * Returns the parsed object, or null if the file does not exist.
 * Throws a descriptive Error on read failure, JSON parse failure, or non-object result.
 * @param {string} filePath  Absolute path to the file.
 * @param {string} label     Human-readable name used in error messages.
 * @returns {object|null}
 */
function readJsonFile(filePath, label) {
  if (!fs.existsSync(filePath)) {
    return null;
  }

  let raw;
  try {
    raw = fs.readFileSync(filePath, 'utf8');
  } catch (error) {
    throw new Error(`Failed to read ${label} at "${filePath}": ${error.message}`);
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new Error(`Failed to parse ${label} at "${filePath}": ${error.message}`);
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error(`${label} at "${filePath}" is not a valid object`);
  }

  return parsed;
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
  const parsed = readJsonFile(filePath, 'marketplaces registry');

  if (!parsed) {
    return { version: '1', marketplaces: [] };
  }

  if (parsed.marketplaces !== undefined && !Array.isArray(parsed.marketplaces)) {
    throw new Error(`Marketplaces registry at "${filePath}" has invalid "marketplaces" field; expected an array`);
  }

  return {
    version: parsed.version || '1',
    marketplaces: parsed.marketplaces || []
  };
}

/**
 * Atomically write JSON data to filePath by writing to a temp file then renaming.
 * Protects against partial-write corruption on process interruption.
 * @param {string} filePath
 * @param {object} data
 */
function writeJsonAtomic(filePath, data) {
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;

  // Preserve the existing file's permissions so rename doesn't silently
  // reset them to the process umask (e.g. 0600 → 0644).
  let existingMode = null;
  try {
    existingMode = fs.statSync(filePath).mode & 0o777;
  } catch (_) {
    /* file doesn't exist yet — use default mode */
  }

  try {
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2) + '\n', 'utf8');
    if (existingMode !== null) {
      fs.chmodSync(tmpPath, existingMode);
    }
    fs.renameSync(tmpPath, filePath);
  } catch (error) {
    try {
      fs.unlinkSync(tmpPath);
    } catch (_) {
      /* ignore cleanup error */
    }
    throw error;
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

  writeJsonAtomic(filePath, registry);
}

/**
 * Add a marketplace entry.  Throws if the name is already registered.
 * @param {{ version: string, marketplaces: Array<object> }} registry
 * @param {{ name: string, source: string, url: string }} entry
 * @returns {{ version: string, marketplaces: Array<object> }}
 */
function addMarketplace(registry, entry) {
  const { url } = entry;
  const name = typeof entry.name === 'string' ? entry.name.trim() : '';
  const source = typeof entry.source === 'string' ? entry.source.trim() : '';

  if (!name) {
    throw new Error('Marketplace name is required');
  }

  if (!source) {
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
    manifestPath: DEFAULT_MANIFEST_PATH,
    addedAt: new Date().toISOString()
  };

  return {
    ...registry,
    marketplaces: [...registry.marketplaces, newEntry]
  };
}

/**
 * Remove a marketplace entry by name.  Throws if not found.
 * @param {{ version: string, marketplaces: Array<object> }} registry
 * @param {string} name
 * @returns {{ version: string, marketplaces: Array<object> }}
 */
function removeMarketplace(registry, name) {
  const normalizedName = typeof name === 'string' ? name.trim() : '';
  if (!normalizedName) {
    throw new Error('Marketplace name is required');
  }

  const index = registry.marketplaces.findIndex(m => m.name === normalizedName);

  if (index === -1) {
    throw new Error(`Marketplace "${normalizedName}" is not registered`);
  }

  return {
    ...registry,
    marketplaces: registry.marketplaces.filter((_, i) => i !== index)
  };
}

/**
 * Look up a marketplace by name.  Returns null if not found.
 * @param {{ version: string, marketplaces: Array<object> }} registry
 * @param {string} name
 * @returns {object|null}
 */
function getMarketplace(registry, name) {
  const normalizedName = typeof name === 'string' ? name.trim() : '';
  if (!normalizedName) {
    return null;
  }
  return registry.marketplaces.find(m => m.name === normalizedName) || null;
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
  const parsed = readJsonFile(filePath, 'installed-plugins registry');

  if (!parsed) {
    return { version: '1', plugins: [] };
  }

  if (parsed.plugins !== undefined && !Array.isArray(parsed.plugins)) {
    throw new Error(`Installed-plugins registry at "${filePath}" has invalid "plugins" field; expected an array`);
  }

  return {
    version: parsed.version || '1',
    plugins: parsed.plugins || []
  };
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

  writeJsonAtomic(filePath, registry);
}

/**
 * Record a plugin installation.  Overwrites any existing entry with the same
 * name+marketplace combination.
 * @param {{ version: string, plugins: Array<object> }} registry
 * @param {{ name: string, marketplace: string, version: string, source: string }} entry
 * @returns {{ version: string, plugins: Array<object> }}
 */
function recordInstalledPlugin(registry, entry) {
  const { version, source } = entry;
  const name = typeof entry.name === 'string' ? entry.name.trim() : '';
  const marketplace = typeof entry.marketplace === 'string' ? entry.marketplace.trim() : '';

  if (!name) {
    throw new Error('Plugin name is required');
  }

  if (!marketplace) {
    throw new Error('Marketplace name is required');
  }

  const filtered = registry.plugins.filter(p => !(p.name === name && p.marketplace === marketplace));

  const newEntry = {
    name,
    marketplace,
    version: version || 'unknown',
    source: source || '',
    installedAt: new Date().toISOString()
  };

  return {
    ...registry,
    plugins: [...filtered, newEntry]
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
  const normalizedName = typeof name === 'string' ? name.trim() : '';
  if (!normalizedName) {
    return null;
  }
  const normalizedMarketplace = marketplace && typeof marketplace === 'string' ? marketplace.trim() : null;
  return registry.plugins.find(
    p => p.name === normalizedName && (normalizedMarketplace ? p.marketplace === normalizedMarketplace : true)
  ) || null;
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

  const trimmed = specifier.trim();
  if (!trimmed) {
    throw new Error('Install specifier must be a non-empty string');
  }

  const atIndex = trimmed.indexOf('@');

  if (atIndex === -1) {
    return { name: trimmed, marketplace: null };
  }

  const name = trimmed.slice(0, atIndex).trim();
  const marketplace = trimmed.slice(atIndex + 1).trim();

  if (!name) {
    throw new Error(`Invalid install specifier "${specifier}": plugin name is empty`);
  }

  if (!marketplace) {
    throw new Error(`Invalid install specifier "${specifier}": marketplace name is empty`);
  }

  return { name, marketplace };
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
  INSTALLED_PLUGINS_FILE
};
