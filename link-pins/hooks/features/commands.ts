// The /link-pins command: with no argument it opens the pane; add, rename, rm, undo and ls work on the list.
import type { EngineInterface, On } from 'claude-code'

import type { Ctx } from '../lib/actions'
import { getCtx } from '../lib/session'
import { add, change, list, setGone } from '../lib/actions'
import { parseAdd } from '../lib/links'
import { PANE_ID, PANE_TITLE } from '../views/links-pane'

export const LINK_HELP = `Usage:
  /link-pins                      open the pane (/link-pins close to close it)
  /link-pins ls                   list the links
  /link-pins add <url> [title]
  /link-pins rename <id> <new title>
  /link-pins rm <id>
  /link-pins undo <id>            put a removed link back`

export async function registerCommands($: EngineInterface) {
  await $.command.register({
    name: 'link-pins',
    description: 'Open the link pane, or add, rename, rm, undo, ls',
    argumentHint: '[close | ls | add <url> [title] | rm <id>]',
  })
}

export async function runLink($: EngineInterface, ctx: Ctx, args: string): Promise<string> {
  const [verb = 'ls', ...rest] = args.trim().split(/\s+/).filter(Boolean)
  if (verb === 'ls' || verb === 'list') return list($, ctx)
  if (verb === 'add') {
    const parsed = parseAdd(rest.join(' '))
    return typeof parsed === 'string' ? parsed : add($, ctx, parsed)
  }
  if (verb === 'rename') {
    const [id, ...words] = rest
    if (!id || words.length === 0) return 'link-pins: rename needs an id and a new title'
    return change($, ctx, id, { title: words.join(' ') })
  }
  if (verb === 'rm' || verb === 'remove' || verb === 'undo') {
    if (!rest[0]) return `link-pins: ${verb} needs an id`
    return setGone($, ctx, rest[0], verb !== 'undo')
  }
  return LINK_HELP
}

export function registerCommandHooks(on: On) {
  on('command.run', { command: 'link-pins' }, async ($, e) => {
    const args = e.args.trim()
    if (args === 'close') {
      await $.ui.close({ id: PANE_ID })
      return { text: 'Link pane closed.' }
    }
    if (args === '') {
      const opened = await $.ui.open({ id: PANE_ID, title: PANE_TITLE, focus: true })
      return { text: opened.isPlaced ? 'Link pane opened.' : `Link pane waits to be placed: ${opened.reason}` }
    }
    return { text: await runLink($, await getCtx($), args) }
  })
}
