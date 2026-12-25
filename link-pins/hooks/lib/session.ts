// This session's context: its resolved settings and its poller's state.
// Module state: a reload of the mod starts it over, and `register` configures it again.
import type { EngineInterface, PluginOptions } from 'claude-code'

import type { Ctx } from './actions'
import { newTicker, resolveConfig } from './store'

let options: PluginOptions = {}
let current: Ctx | undefined
let pending: Promise<Ctx> | undefined

export function configure(next: PluginOptions): void {
  options = next
  current = undefined
  pending = undefined
}

/** The context once built, for drawing code that must not wait. */
export function currentCtx(): Ctx | undefined {
  return current
}

async function build($: EngineInterface): Promise<Ctx> {
  current = { cfg: await resolveConfig($, options), ticker: newTicker() }
  return current
}

export async function getCtx($: EngineInterface): Promise<Ctx> {
  pending ??= build($)
  return pending
}
