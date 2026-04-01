---
description: Manage plugin marketplace sources — add, remove, list, or inspect registered marketplaces
---

# /plugin-marketplace

Manage the registry of plugin marketplace sources. Each marketplace is a GitHub repository that publishes a `.claude-plugin/marketplace.json` catalog.

## Usage

```
/plugin-marketplace add <owner/repo>
/plugin-marketplace remove <name>
/plugin-marketplace list
/plugin-marketplace show <name>
```

## Examples

```
/plugin-marketplace add affaan-m/everything-claude-code
/plugin-marketplace list
/plugin-marketplace show everything-claude-code
/plugin-marketplace remove everything-claude-code
```

## Notes

- Marketplace entries are stored in `.claude-plugin/marketplaces.json`.
- The marketplace `name` is derived from the repository name portion of `<owner/repo>`.
- After adding a marketplace, install plugins from it with `/plugin-install`.
- To use the built-in everything-claude-code marketplace, run:
  `/plugin-marketplace add affaan-m/everything-claude-code`
