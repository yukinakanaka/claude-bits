# claude-bits 🧩

**Small add-ons for Claude Code, built as [mods](https://code.claude.com/docs/en/plugins/mods/overview).** Each one fixes one everyday annoyance. Pick the ones you want and install them.

## 🔗 [link-pins](link-pins/)

**Stop scrolling back for that PR link.** Keep the PRs, tickets, threads and docs you need right now in a side pane, next to your conversation.

[![Adding, removing and restoring links in the link-pins pane](link-pins/demo.gif)](link-pins/)

- 📌 **One click away:** links are grouped into Pull requests, Jira, Slack, Docs and more.
- 💬 **Just ask:** "Add this PR to link-pins." Claude can also pin links by itself as you work.
- 🗂️ **One list per agent:** or share one between all your sessions.

```
/plugin install link-pins --marketplace yukinakanaka/claude-bits
```

Then open the pane with `/link-pins` (in the terminal, Claude Code v2.1.287 or later). See the [link-pins guide](link-pins/README.md) for commands and settings.

## Install from a local clone

```
claude plugin marketplace add <path to this folder>
```

Then, in Claude Code: `/plugin install link-pins@claude-bits`.

## Adding a mod

1. Make a folder at the top level with its own `.claude-plugin/plugin.json`.
2. Add it to `plugins` in `.claude-plugin/marketplace.json` with `"source": "./<folder>"`.
3. Add a section for it to this README.
