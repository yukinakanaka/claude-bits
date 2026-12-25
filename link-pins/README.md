# link-pins

Stop scrolling back for that PR link 🔗

![Adding, removing and restoring links in the link-pins pane](demo.gif)

## Install

```
/plugin install link-pins --marketplace yukinakanaka/claude-bits
```

## Use

Open the pane with `/link-pins` (close it with `/link-pins close`).

- **Add:** paste a URL into the field under the list, with an optional title after it.
- **Open:** click a link.
- **Remove:** press `×`. A message shows how to get the link back.

Claude can add and remove links by itself as you work.

### Commands

- `/link-pins ls`: list the links
- `/link-pins add <url> [title]`: add a link
- `/link-pins rename <id> <new title>`: change the title
- `/link-pins rm <id>`: remove a link
- `/link-pins undo <id>`: put a removed link back

`/link-pins ls` shows the ids. The first few characters are enough.

### Or just ask Claude

You don't have to remember the commands. Ask in your own words, in any language, and Claude does it for you. No ids needed.

| Command | Or say something like |
| --- | --- |
| `/link-pins ls` | "What links do we have pinned?" |
| `/link-pins add <url> [title]` | "Add https://github.com/acme/api/pull/42 to link-pins" |
| `/link-pins rename <id> <new title>` | "Rename the design doc link to 'API design v2'" |
| `/link-pins rm <id>` | "Remove the Jira link, we're done with it" |
| `/link-pins undo <id>` | "Put back the links I removed" |

You can also ask for things that no single command does:

- "Pin every PR you opened today."
- "Remove the links to merged PRs."
- "Add the Slack thread we just talked about, and note why it matters."

## Settings

You don't need to change anything. Each agent gets its own list by default. Change these in `/config` or with environment variables.

- **Data file** (`LINK_PINS_FILE`): where the list is saved. Default: `~/.claude/link-pins/{owner}.json`. To share one list between all sessions, use a path without `{owner}`.
- **Owner** (`LINK_PINS_OWNER`, then `TODO_BOARD_OWNER`): the name that replaces `{owner}`. Default: the working folder's name.
- **Reload every**: how often the pane re-reads the file, in seconds. Default: `3`.
- **Extra sections** (`customKinds`): your own headings, as `Label=text in the URL` pairs separated by commas. They are shown first. Default: none.

### Examples

Share one list between all sessions, in `~/.claude/settings.json`:

```json
{
  "pluginConfigs": {
    "link-pins@claude-bits": {
      "options": {
        "dataFile": "~/.claude/link-pins/shared.json",
        "pollSeconds": 10
      }
    }
  }
}
```

Add your own headings, for example for Datadog and the AWS console:

```json
{
  "pluginConfigs": {
    "link-pins@claude-bits": {
      "options": {
        "customKinds": "Datadog=datadoghq.com, AWS=console.aws.amazon.com"
      }
    }
  }
}
```

Give one session its own name, when you start it:

```
LINK_PINS_OWNER=reviewer claude
```

This list is saved in `~/.claude/link-pins/reviewer.json`.

Use a separate list for one project:

```
LINK_PINS_FILE=~/work/my-project/links.json claude
```

## Good to know

- Works on macOS and Linux.
- Links are grouped by their URL: Pull requests, GitHub, Jira, Slack, Docs, Artifact and Other.
- Adding the same URL again updates it. It does not add a second row.
- The last 20 removed links can be restored.
- If two sessions write at the same instant, one change can be lost.
- A broken data file is shown as an error and is never overwritten.

## Data file format

```json
{
  "version": 1,
  "links": [
    {
      "id": "k3x9",
      "url": "https://github.com/acme/api/pull/42",
      "title": "Retry fix",
      "kind": "pr",
      "note": "",
      "created": "2026-11-30T08:00:00.000Z",
      "updated": "2026-11-30T08:00:00.000Z"
    }
  ]
}
```

## Development

```
claude plugin validate .
claude plugin test .
npx -p typescript tsc -p .
```

## License

MIT
