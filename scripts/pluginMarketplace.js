#!/usr/bin/env node
'use strict';

/**
 * Plugin marketplace management CLI.
 *
 * Usage:
 *   node scripts/pluginMarketplace.js add <owner/repo>
 *   node scripts/pluginMarketplace.js remove <name>
 *   node scripts/pluginMarketplace.js list [--json]
 *   node scripts/pluginMarketplace.js show <name> [--json]
 */

const { loadMarketplaces, saveMarketplaces, addMarketplace, removeMarketplace, getMarketplace, deriveUrl } = require('./lib/pluginRegistry');

function showHelp(exitCode = 0) {
  console.log(`
Plugin marketplace management

Usage:
  node scripts/pluginMarketplace.js add <owner/repo>    Register a GitHub-hosted marketplace
  node scripts/pluginMarketplace.js remove <name>       Remove a registered marketplace
  node scripts/pluginMarketplace.js list [--json]       List all registered marketplaces
  node scripts/pluginMarketplace.js show <name> [--json] Show details for one marketplace

Examples:
  node scripts/pluginMarketplace.js add affaan-m/everything-claude-code
  node scripts/pluginMarketplace.js list
  node scripts/pluginMarketplace.js show everything-claude-code
  node scripts/pluginMarketplace.js remove everything-claude-code
`);
  process.exit(exitCode);
}

function parseArgs(argv) {
  const args = argv.slice(2);

  if (args.length === 0 || args[0] === '--help' || args[0] === '-h') {
    return { help: true };
  }

  const command = args[0];
  const parsed = { command, positional: [], json: false, help: false };

  for (let i = 1; i < args.length; i++) {
    if (args[i] === '--json') {
      parsed.json = true;
    } else if (args[i] === '--help' || args[i] === '-h') {
      parsed.help = true;
    } else if (args[i].startsWith('--')) {
      throw new Error(`Unknown flag: ${args[i]}`);
    } else {
      parsed.positional.push(args[i]);
    }
  }

  if (parsed.json && parsed.command !== 'list' && parsed.command !== 'show') {
    throw new Error('--json is only supported for "list" and "show"');
  }

  return parsed;
}

/**
 * Derive a marketplace name from a GitHub owner/repo string.
 * Uses the repo part as the canonical name.
 * @param {string} ownerRepo  e.g. "affaan-m/everything-claude-code"
 * @returns {string}          e.g. "everything-claude-code"
 */
function nameFromOwnerRepo(ownerRepo) {
  const parts = ownerRepo.split('/');
  return parts[parts.length - 1];
}

function cmdAdd(positional) {
  if (positional.length !== 1) {
    throw new Error('Usage: marketplace add <owner/repo>');
  }

  const ownerRepo = positional[0];

  // Validate rough shape: "owner/repo"
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(ownerRepo)) {
    throw new Error(`"${ownerRepo}" does not look like a valid GitHub owner/repo (expected owner/repo)`);
  }

  const name = nameFromOwnerRepo(ownerRepo);
  const source = `github:${ownerRepo}`;
  const url = deriveUrl(source);

  const registry = loadMarketplaces();
  const updated = addMarketplace(registry, { name, source, url });
  saveMarketplaces(updated);

  console.log(`Marketplace "${name}" added (${source})`);
}

function cmdRemove(positional) {
  if (positional.length !== 1) {
    throw new Error('Usage: marketplace remove <name>');
  }

  const name = positional[0];
  const registry = loadMarketplaces();
  const updated = removeMarketplace(registry, name);
  saveMarketplaces(updated);

  console.log(`Marketplace "${name}" removed`);
}

function cmdList(positional, json) {
  if (positional.length > 0) {
    throw new Error('"list" takes no positional arguments');
  }

  const registry = loadMarketplaces();

  if (json) {
    console.log(JSON.stringify({ marketplaces: registry.marketplaces }, null, 2));
    return;
  }

  if (registry.marketplaces.length === 0) {
    console.log('No marketplaces registered. Use "add <owner/repo>" to register one.');
    return;
  }

  console.log('Registered marketplaces:\n');
  for (const m of registry.marketplaces) {
    console.log(`  ${m.name}`);
    console.log(`    source:  ${m.source}`);
    console.log(`    url:     ${m.url}`);
    console.log(`    added:   ${m.addedAt}`);
  }
}

function cmdShow(positional, json) {
  if (positional.length !== 1) {
    throw new Error('Usage: marketplace show <name>');
  }

  const name = positional[0];
  const registry = loadMarketplaces();
  const entry = getMarketplace(registry, name);

  if (!entry) {
    throw new Error(`Marketplace "${name}" is not registered`);
  }

  if (json) {
    console.log(JSON.stringify(entry, null, 2));
    return;
  }

  console.log(`Marketplace: ${entry.name}`);
  console.log(`  source:       ${entry.source}`);
  console.log(`  url:          ${entry.url}`);
  console.log(`  manifestPath: ${entry.manifestPath}`);
  console.log(`  addedAt:      ${entry.addedAt}`);
}

function main() {
  try {
    const options = parseArgs(process.argv);

    if (options.help) {
      showHelp(0);
    }

    switch (options.command) {
      case 'add':
        cmdAdd(options.positional);
        break;
      case 'remove':
        cmdRemove(options.positional);
        break;
      case 'list':
        cmdList(options.positional, options.json);
        break;
      case 'show':
        cmdShow(options.positional, options.json);
        break;
      default:
        throw new Error(`Unknown command: ${options.command}. Run with --help for usage.`);
    }
  } catch (error) {
    console.error(`Error: ${error.message}`);
    process.exit(1);
  }
}

main();
