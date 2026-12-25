// The file layer: where the list lives, reading it into the `view` value the
// pane draws from, and writing it back atomically. Every write re-reads the
// file first, so concurrent sessions lose at most a change made in the same
// instant (last writer wins).
import { atom, update } from 'claude-code'
import type { EngineInterface, PluginOptions } from 'claude-code'

import type { LinkFile, LinksView } from '../../types'
import type { CustomKind } from './links'
import { emptyFile, parseCustomKinds, parseFile, serialize } from './links'

type $ = EngineInterface

export const view = atom({ plugin: 'link-pins', key: 'view' } as const, null, { shape: 'view-1' })

export type Config = { file: string; owner: string; pollMs: number; customKinds: CustomKind[] }

/** One list per owner by default: `{owner}` stands for this session's owner. */
const DEFAULT_FILE = '~/.claude/link-pins/{owner}.json'

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

const basename = (path: string) => path.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || 'session'

/** An owner name made safe to stand in a file name. */
const fileSafe = (name: string) => name.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[.-]+/, '') || 'session'

/**
 * Settings first from the environment, then userConfig, then defaults. The
 * owner falls back to TODO_BOARD_OWNER, so one variable names an agent for both mods.
 */
export async function resolveConfig($: $, options: PluginOptions): Promise<Config> {
  const home = (await $.env.get('HOME')) ?? ''
  const owner =
    str(await $.env.get('LINK_PINS_OWNER')) ||
    str(await $.env.get('TODO_BOARD_OWNER')) ||
    str(options.owner) ||
    basename(await $.session.root())
  const raw = (str(await $.env.get('LINK_PINS_FILE')) || str(options.dataFile) || DEFAULT_FILE).replaceAll(
    '{owner}',
    fileSafe(owner),
  )
  const file = raw === '~' ? home : raw.startsWith('~/') ? `${home}/${raw.slice(2)}` : raw
  const seconds = typeof options.pollSeconds === 'number' && options.pollSeconds > 0 ? options.pollSeconds : 3
  const customKinds = parseCustomKinds(str(options.customKinds))
  return { file, owner, pollMs: Math.max(1000, Math.round(seconds * 1000)), customKinds }
}

const isMissing = (err: unknown) => /ENOENT/.test(String((err as Error)?.message ?? err))

/** Reads the file; a missing file is an empty list. Throws on a bad file. */
export async function readFile($: $, cfg: Config): Promise<LinkFile> {
  let text: string
  try {
    text = await $.fs.read(cfg.file)
  } catch (err) {
    if (isMissing(err)) return emptyFile()
    throw err
  }
  return parseFile(text)
}

/** Writes beside the file, then renames over it, so no reader sees half a file. */
export async function writeFile($: $, cfg: Config, file: LinkFile): Promise<void> {
  const bytes = new Uint8Array(4)
  crypto.getRandomValues(bytes)
  const tmp = `${cfg.file}.${Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')}.tmp`
  await $.fs.write(tmp, serialize(file))
  const moved = await $.process.run(['mv', '-f', tmp, cfg.file], { timeoutMs: 5000 })
  if (moved.exitCode !== 0) throw new Error(`could not replace ${cfg.file}: ${moved.stderr.trim()}`)
}

/** Poller state kept between ticks. */
export type Ticker = { lastMtime: number }

export const newTicker = (): Ticker => ({ lastMtime: -1 })

/** Re-reads the file into `view` when it changed; `force` reads it regardless. */
export async function refresh($: $, cfg: Config, t: Ticker, force = false): Promise<void> {
  let mtime = 0
  try {
    mtime = (await $.fs.stat(cfg.file)).mtimeMs
  } catch (err) {
    if (!isMissing(err)) mtime = -2
  }
  if (!force && mtime === t.lastMtime) return
  t.lastMtime = mtime
  let next: LinksView
  try {
    next = { links: (await readFile($, cfg)).links, file: cfg.file, error: null }
  } catch (err) {
    next = { links: [], file: cfg.file, error: String((err as Error)?.message ?? err) }
  }
  await update($, view, () => next)
}

/**
 * Applies `change` to a fresh read of the file and writes it back. Refuses to
 * overwrite a file it cannot parse, so a hand edit gone wrong is never lost.
 */
export async function mutate<R>(
  $: $,
  cfg: Config,
  t: Ticker,
  change: (file: LinkFile, nowIso: string) => { file: LinkFile; result: R } | string,
): Promise<R | string> {
  let file: LinkFile
  try {
    file = await readFile($, cfg)
  } catch (err) {
    return `link-pins: not writing, ${cfg.file} could not be read: ${String((err as Error)?.message ?? err)}`
  }
  const out = change(file, new Date(await $.clock.now()).toISOString())
  if (typeof out === 'string') return out
  await writeFile($, cfg, out.file)
  await refresh($, cfg, t, true)
  return out.result
}
