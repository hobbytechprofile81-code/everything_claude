---
description: Install a Claude Code plugin from a registered marketplace
---

# /plugin-install

Install a plugin from a registered marketplace. The marketplace must have been added first with `/plugin-marketplace add`.

## Usage

```
/plugin-install <plugin>@<marketplace>
/plugin-install <plugin>@<marketplace> --dry-run
/plugin-install --list
```

## Specifier format

`<plugin-name>@<marketplace-name>`

The marketplace name is the one shown by `/plugin-marketplace list`.

## Examples

```
/plugin-install everything-claude-code@everything-claude-code
/plugin-install everything-claude-code@everything-claude-code --dry-run
/plugin-install --list
```

## Notes

- Install state is persisted in `.claude-plugin/installed-plugins.json`.
- `--dry-run` previews the install without writing any state.
- Re-installing an already-installed plugin overwrites the existing entry.
