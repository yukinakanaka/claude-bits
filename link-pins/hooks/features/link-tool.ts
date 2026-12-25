// The `link` tool the model calls to keep the links that matter on the shared list.
import type { EngineInterface, On } from 'claude-code'

import type { LinkToolInput } from '../../types'
import type { Ctx } from '../lib/actions'
import { getCtx } from '../lib/session'
import { add, change, list, setGone } from '../lib/actions'
import type { LinkPatch } from '../lib/links'

export const TOOL_NAME = 'link'
export const TOOL_ID = 'mcp__link-pins__link'

const DESCRIPTION = `Read and update the shared list of important links (PRs, Jira issues, Slack threads, docs) that this and other Claude sessions see in a side pane.
Add a link when a PR, issue, thread or doc becomes central to the current work, with a short title that says what it is for; remove it when it no longer matters.
Actions: list, add (url required; the same url again updates it), update (id + url/title/note; "" clears title or note), remove (id).
The kind (PR, Jira, Slack, Docs, Other) comes from the URL. Ids may be given by a unique prefix.`

export async function registerTool($: EngineInterface) {
  return $.tool.register({
    name: TOOL_NAME,
    description: DESCRIPTION,
    isDeferred: false,
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['list', 'add', 'update', 'remove'] },
        id: { type: 'string', description: 'Link id (or a unique prefix) for update and remove.' },
        url: { type: 'string', description: 'http:// or https:// URL.' },
        title: { type: 'string', description: 'Short label; derived from the URL when left out.' },
        note: { type: 'string' },
      },
      required: ['action'],
    },
  })
}

const patchOf = (e: LinkToolInput): LinkPatch => {
  const p: LinkPatch = {}
  if (typeof e.url === 'string') p.url = e.url
  if (typeof e.title === 'string') p.title = e.title
  if (typeof e.note === 'string') p.note = e.note
  return p
}

export async function runTool($: EngineInterface, ctx: Ctx, e: LinkToolInput): Promise<string> {
  switch (e.action) {
    case 'list':
      return list($, ctx)
    case 'add':
      if (!e.url) return 'link-pins: add needs a url'
      return add($, ctx, { ...patchOf(e), url: e.url })
    case 'update':
      if (!e.id) return 'link-pins: update needs an id'
      return change($, ctx, e.id, patchOf(e))
    case 'remove':
      if (!e.id) return 'link-pins: remove needs an id'
      return setGone($, ctx, e.id, true)
    default:
      return `link-pins: unknown action ${String(e.action)}`
  }
}

export function registerToolHook(on: On) {
  on('tool.run', { tool: TOOL_ID }, async ($, e) => {
    const text = await runTool($, await getCtx($), e)
    return { result: text }
  }).catch(() => ({ result: 'link-pins: the list could not be read or written; see claude --debug.' }))
}
