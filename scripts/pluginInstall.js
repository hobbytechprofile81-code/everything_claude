#!/usr/bin/env node
'use strict';

/**
 * Plugin install CLI.
 *
 * NOTE: This command records install intent (metadata) in
 * .claude-plugin/installed-plugins.json. It does NOT download or deploy plugin
 * assets — actual file installation is performed by the ECC install runtime
 * (scripts/install-apply.js). Use this command to register which plugins are
 * declared for a project; use `ecc install` to materialise them.
 *
 * Usage:
 *   node scripts/pluginInstall.js <plugin>@<marketplace>
 *   node scripts/pluginInstall.js <plugin>@<marketplace> --dry-run
 *   node scripts/pluginInstall.js --list
 */

const { loadMarketplaces, loadInstalledPlugins, saveInstalledPlugins, recordInstalledPlugin, getMarketplace, getInstalledPlugin, parseInstallSpecifier } = require('./lib/pluginRegistry');

function showHelp(exitCode = 0) {
  console.log(`
Install a Claude Code plugin from a registered marketplace

Usage:
  node scripts/pluginInstall.js <plugin>@<marketplace>           Install a plugin
  node scripts/pluginInstall.js <plugin>@<marketplace> --dry-run Preview without recording
  node scripts/pluginInstall.js --list [--json]                  List installed plugins

Specifier format:
  <plugin-name>@<marketplace-name>

  The marketplace must have been added first via:
    node scripts/pluginMarketplace.js add <owner/repo>

Examples:
  node scripts/pluginInstall.js everything-claude-code@everything-claude-code
  node scripts/pluginInstall.js everything-claude-code@everything-claude-code --dry-run
  node scripts/pluginInstall.js --list
`);
  process.exit(exitCode);
}

function parseArgs(argv) {
  const args = argv.slice(2);

  if (args.length === 0 || args[0] === '--help' || args[0] === '-h') {
    return { help: true };
  }

  const parsed = {
    specifier: null,
    list: false,
    dryRun: false,
    json: false,
    help: false
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];

    if (arg === '--list') {
      parsed.list = true;
    } else if (arg === '--dry-run') {
      parsed.dryRun = true;
    } else if (arg === '--json') {
      parsed.json = true;
    } else if (arg === '--help' || arg === '-h') {
      parsed.help = true;
    } else if (!arg.startsWith('--')) {
      if (parsed.specifier !== null) {
        throw new Error(`Unexpected positional argument: ${arg}`);
      }
      parsed.specifier = arg;
    } else {
      throw new Error(`Unknown flag: ${arg}`);
    }
  }

  if (parsed.list && parsed.specifier) {
    throw new Error('--list cannot be combined with a plugin specifier');
  }

  if (parsed.list && parsed.dryRun) {
    throw new Error('--dry-run cannot be combined with --list');
  }

  if (parsed.json && !parsed.list) {
    throw new Error('--json requires --list');
  }

  return parsed;
}

function cmdList(json) {
  const registry = loadInstalledPlugins();

  if (json) {
    console.log(JSON.stringify({ plugins: registry.plugins }, null, 2));
    return;
  }

  if (registry.plugins.length === 0) {
    console.log('No plugins installed yet.');
    return;
  }

  console.log('Installed plugins:\n');
  for (const p of registry.plugins) {
    console.log(`  ${p.name}@${p.marketplace}`);
    console.log(`    version:     ${p.version}`);
    console.log(`    source:      ${p.source}`);
    console.log(`    installedAt: ${p.installedAt}`);
  }
}

function cmdInstall(specifier, dryRun) {
  if (!specifier) {
    throw new Error('Specifier required. Usage: pluginInstall.js <plugin>@<marketplace>');
  }

  const { name, marketplace } = parseInstallSpecifier(specifier);

  if (!marketplace) {
    throw new Error(`No marketplace specified in "${specifier}". Use the format <plugin>@<marketplace>.`);
  }

  const marketplaceRegistry = loadMarketplaces();
  const marketplaceEntry = getMarketplace(marketplaceRegistry, marketplace);

  if (!marketplaceEntry) {
    throw new Error(`Marketplace "${marketplace}" is not registered. ` + `Run: node scripts/pluginMarketplace.js add <owner/repo>`);
  }

  const pluginRegistry = loadInstalledPlugins();
  const existing = getInstalledPlugin(pluginRegistry, name, marketplace);

  if (existing && !dryRun) {
    console.log(`Plugin "${name}@${marketplace}" is already installed (version ${existing.version}). Reinstalling.`);
  }

  const pluginEntry = {
    name,
    marketplace,
    version: 'latest',
    source: marketplaceEntry.source
  };

  if (dryRun) {
    console.log('[dry-run] Would register plugin (metadata only — run "ecc install" to deploy assets):');
    console.log(`  name:        ${pluginEntry.name}`);
    console.log(`  marketplace: ${pluginEntry.marketplace}`);
    console.log(`  source:      ${pluginEntry.source}`);
    console.log(`  url:         ${marketplaceEntry.url}`);
    return;
  }

  const updated = recordInstalledPlugin(pluginRegistry, pluginEntry);
  saveInstalledPlugins(updated);

  console.log(`Plugin "${name}" registered from marketplace "${marketplace}"`);
  console.log(`  source: ${marketplaceEntry.source}`);
  console.log(`  url:    ${marketplaceEntry.url}`);
  console.log(`  note:   install intent recorded — run "ecc install" to deploy plugin assets`);
}

function main() {
  try {
    const options = parseArgs(process.argv);

    if (options.help) {
      showHelp(0);
    }

    if (options.list) {
      cmdList(options.json);
      return;
    }

    cmdInstall(options.specifier, options.dryRun);
  } catch (error) {
    console.error(`Error: ${error.message}`);
    process.exit(1);
  }
}

main();
