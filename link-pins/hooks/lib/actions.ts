// The operations every front end shares (the pane, the model's tool, the
// /link-pins command). Each answers a line of text for the person or the model.
import type { EngineInterface } from 'claude-code'

import type { LinkItem } from '../../types'
import type { Config, Ticker } from './store'
import { mutate, readFile } from './store'
import type { LinkPatch } from './links'
import { addLink, checkPatch, describe, findLink, groups, setRemoved, updateLink } from './links'

type $ = EngineInterface

/** What a session holds while it runs: its settings and its poller's state. */
export type Ctx = { cfg: Config; ticker: Ticker }

export async function list($: $, ctx: Ctx): Promise<string> {
  let links: LinkItem[]
  try {
    links = (await readFile($, ctx.cfg)).links
  } catch (err) {
    return `link-pins: ${ctx.cfg.file} could not be read: ${String((err as Error)?.message ?? err)}`
  }
  const live = groups(links, ctx.cfg.customKinds).flatMap(g => g.links)
  return live.length === 0 ? 'No links.' : live.map(l => describe(l, ctx.cfg.customKinds)).join('\n')
}

export async function add($: $, ctx: Ctx, p: LinkPatch & { url: string }): Promise<string> {
  const bad = checkPatch(p)
  if (bad) return `link-pins: ${bad}`
  const r = await mutate($, ctx.cfg, ctx.ticker, (file, now) => {
    const { file: next, link } = addLink(file, p, now)
    return { file: next, result: link }
  })
  return typeof r === 'string' ? r : `Added ${describe(r, ctx.cfg.customKinds)}`
}

export async function change($: $, ctx: Ctx, ref: string, p: LinkPatch): Promise<string> {
  const bad = checkPatch(p)
  if (bad) return `link-pins: ${bad}`
  const r = await mutate($, ctx.cfg, ctx.ticker, (file, now) => {
    const found = findLink(file, ref)
    if (typeof found === 'string') return `link-pins: ${found}`
    const next = updateLink(file, found.id, p, now)
    return { file: next, result: next.links.find(l => l.id === found.id)! }
  })
  return typeof r === 'string' ? r : `Updated ${describe(r, ctx.cfg.customKinds)}`
}

/** Removes a link (`removed` true) or puts it back (false). */
export async function setGone($: $, ctx: Ctx, ref: string, removed: boolean): Promise<string> {
  const r = await mutate($, ctx.cfg, ctx.ticker, (file, now) => {
    const found = findLink(file, ref)
    if (typeof found === 'string') return `link-pins: ${found}`
    const next = setRemoved(file, found.id, removed, now)
    return { file: next, result: next.links.find(l => l.id === found.id)! }
  })
  return typeof r === 'string' ? r : `${removed ? 'Removed' : 'Restored'} ${describe(r, ctx.cfg.customKinds)}`
}
