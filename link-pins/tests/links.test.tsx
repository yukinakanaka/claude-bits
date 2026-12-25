import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

import type { LinkFile, LinkItem } from '../types'
import { groups, kindOf, labelOf, parseAdd, parseCustomKinds } from '../hooks/lib/links'

// No owner is set, so the owner is the working folder's name (demo).
const FILE = '/home/test/.claude/link-pins/demo.json'
const NOW = Date.UTC(2026, 10, 30, 9, 0)
const T = '2026-11-30T08:00:00.000Z'

const link = (over: Partial<LinkItem> & { id: string; url: string }): LinkItem => ({
  kind: kindOf(over.url),
  created: T,
  updated: T,
  ...over,
})

const SEED: LinkFile = {
  version: 1,
  links: [
    link({ id: 'pr01', url: 'https://github.com/acme/api/pull/42', title: 'Retry fix' }),
    link({ id: 'jr01', url: 'https://acme.atlassian.net/browse/OPS-7' }),
    link({ id: 'sl01', url: 'https://acme.slack.com/archives/C0123/p1700000000' }),
    link({ id: 'dc01', url: 'https://docs.google.com/document/d/abc/edit', title: 'Design doc' }),
  ],
}

/** An in-memory disk under the plugin: fs.read/stat/write, and `mv` for process.run. */
const fakeDisk = (on: On, seed: LinkFile) => {
  const files = new Map<string, { text: string; mtimeMs: number }>()
  let tick = 1
  files.set(FILE, { text: JSON.stringify(seed), mtimeMs: tick })
  on('fs.read', (_, e) => ({ value: files.get(e.path)?.text ?? '' }))
  on('fs.stat', (_, e) => ({
    value: { kind: 'file' as const, size: 0, mtimeMs: files.get(e.path)?.mtimeMs ?? 0, isLink: false },
  }))
  on('fs.write', (_, e) => {
    files.set(e.path, { text: e.text, mtimeMs: ++tick })
    return { value: undefined }
  })
  on('process.run', (_, e) => {
    const [cmd, , from, to] = e.argv
    if (cmd === 'mv' && from && to) {
      const f = files.get(from)
      if (f) files.set(to, { ...f, mtimeMs: ++tick })
      files.delete(from)
    }
    return { value: { exitCode: 0, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  return { list: (): LinkFile => JSON.parse(files.get(FILE)!.text) as LinkFile, files }
}

const engine = (on: On, seed: LinkFile = SEED, env: Record<string, string> = {}) => {
  mock.env(on, { HOME: '/home/test', ...env })
  mock.clock(on, { now: NOW })
  on('session.root', () => ({ value: '/work/demo' }))
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('tool.register', (_, e) => ({ value: { tool: `mcp__link-pins__${e.name}` } }))
  on('ui.open', () => ({ value: { isPlaced: true as const } }))
  on('ui.toast', () => ({ value: undefined }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  return fakeDisk(on, seed)
}

const PANE = {
  plugin: 'link-pins',
  component: 'Pane',
  requestId: 'link-pins',
  props: {
    title: 'Links',
    isFocused: false,
    bodyColumns: 60,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  },
} as const

test('kinds and short labels come from the URL', () => {
  expect(kindOf('https://github.com/acme/api/pull/42')).toBe('pr')
  expect(kindOf('https://gitlab.com/acme/api/-/merge_requests/3')).toBe('pr')
  expect(kindOf('https://acme.atlassian.net/browse/OPS-7')).toBe('jira')
  expect(kindOf('https://acme.slack.com/archives/C0123/p1700000000')).toBe('slack')
  expect(kindOf('https://acme.atlassian.net/wiki/spaces/X/pages/1')).toBe('doc')
  expect(kindOf('https://example.com/x')).toBe('other')
  expect(kindOf('https://github.com/acme/api')).toBe('github')
  expect(kindOf('https://claude.ai/artifact/abc')).toBe('artifact')
  expect(kindOf('https://claude.ai/code/artifact/abc')).toBe('artifact')
  expect(kindOf('https://claude.ai/chat/abc')).toBe('doc')
  expect(labelOf('https://github.com/acme/api')).toBe('acme/api')
  expect(labelOf('https://github.com/acme/api/issues/5')).toBe('acme/api#5')
  expect(labelOf('https://github.com/acme/api/pull/42')).toBe('acme/api#42')
  expect(labelOf('https://acme.atlassian.net/browse/OPS-7')).toBe('OPS-7')
  expect(labelOf('https://acme.slack.com/archives/C0123/p1700000000')).toBe('Slack C0123')
  expect(groups(SEED.links).map(g => g.label)).toEqual(['Pull requests', 'Jira', 'Slack', 'Docs'])
  expect(parseAdd('Retry fix https://github.com/acme/api/pull/42')).toEqual({
    url: 'https://github.com/acme/api/pull/42',
    title: 'Retry fix',
  })
  expect(parseAdd('no url here')).toContain('needs a URL')
})

test('the pane draws links by kind, adds and removes; /link-pins undo restores', async ($, on) => {
  const disk = engine(on)
  await $.session.start({ cwd: '/work/demo', surface: 'terminal', isInteractive: true })

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ type: 'Text', text: 'Pull requests' }))?.text).toBe('Pull requests')
    expect(await ui.find({ type: 'Link', text: /Retry fix/ })).toBeDefined()
    expect(await ui.find({ type: 'Link', text: /OPS-7/ })).toBeDefined()
    await ui.unmount()
  }

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await $.ui.input({ plugin: 'link-pins', key: 'add', text: 'https://github.com/acme/web/pull/9 Login page' })
  expect(disk.list().links.find(l => l.url.endsWith('/pull/9'))).toMatchObject({ kind: 'pr', title: 'Login page' })

  await ui.press({ key: 'rm-jr01' })
  expect(disk.list().links.find(l => l.id === 'jr01')?.removed).toBeTruthy()
  await $.command.run({ command: 'link-pins', args: 'undo jr01', origin: { kind: 'composer' }, presentation: { isFullscreen: true, columns: 120 } })
  expect(disk.list().links.find(l => l.id === 'jr01')?.removed).toBeUndefined()
  await ui.unmount()
})

test('the link tool adds, dedupes, updates and removes', async ($, on) => {
  const disk = engine(on)
  await $.session.start({ cwd: '/work/demo', surface: 'terminal', isInteractive: true })
  const run = (input: Record<string, unknown>) =>
    $.tool.run({ tool: 'mcp__link-pins__link', tool_use_id: 't', action: 'list', ...input })

  expect(String((await run({ action: 'add', url: 'https://acme.atlassian.net/browse/OPS-9' })).result)).toContain('OPS-9')
  const before = disk.list().links.length
  await run({ action: 'add', url: 'https://acme.atlassian.net/browse/OPS-9', title: 'Rollout' })
  expect(disk.list().links.length).toBe(before)
  expect(disk.list().links.find(l => l.url.endsWith('OPS-9'))?.title).toBe('Rollout')

  expect(String((await run({ action: 'add', url: 'ftp://x' })).result)).toContain('url must start')
  await run({ action: 'remove', id: 'pr01' })
  expect(String((await run({ action: 'list' })).result)).not.toContain('Retry fix')
})

test('/link-pins add, rename, rm and undo work from the prompt', async ($, on) => {
  const disk = engine(on)
  await $.session.start({ cwd: '/work/demo', surface: 'terminal', isInteractive: true })
  const run = (args: string) =>
    $.command.run({ command: 'link-pins', args, origin: { kind: 'composer' }, presentation: { isFullscreen: true, columns: 120 } })

  expect((await run('add https://example.com/runbook Runbook')).text).toContain('Runbook')
  const added = disk.list().links.find(l => l.title === 'Runbook')!
  await run(`rename ${added.id} On-call runbook`)
  expect(disk.list().links.find(l => l.id === added.id)?.title).toBe('On-call runbook')
  await run(`rm ${added.id.slice(0, 3)}`)
  expect(disk.list().links.find(l => l.id === added.id)?.removed).toBeTruthy()
  await run(`undo ${added.id}`)
  expect(disk.list().links.find(l => l.id === added.id)?.removed).toBeUndefined()
  expect((await run('nonsense')).text).toContain('Usage:')
})

test("each agent gets its own file, named by TODO_BOARD_OWNER", async ($, on) => {
  const disk = engine(on, SEED, { TODO_BOARD_OWNER: 'reviewer' })
  await $.session.start({ cwd: '/work/demo', surface: 'terminal', isInteractive: true })
  await $.tool.run({ tool: 'mcp__link-pins__link', tool_use_id: 't', action: 'add', url: 'https://x.test/a' })
  const mine = disk.files.get('/home/test/.claude/link-pins/reviewer.json')?.text ?? ''
  expect(mine).toContain('https://x.test/a')
  expect(disk.files.get(FILE)?.text).not.toContain('https://x.test/a')
})

test('a file that does not parse is never overwritten', async ($, on) => {
  const disk = engine(on)
  disk.files.set(FILE, { text: '{ broken', mtimeMs: 99 })
  await $.session.start({ cwd: '/work/demo', surface: 'terminal', isInteractive: true })
  const r = await $.tool.run({ tool: 'mcp__link-pins__link', tool_use_id: 't', action: 'add', url: 'https://x.test/' })
  expect(String(r.result)).toContain('not writing')
  expect(disk.files.get(FILE)?.text).toBe('{ broken')
})

test('custom sections come first and win over the built-in kinds', () => {
  const custom = parseCustomKinds('Design=docs.google.com, broken, =x, Y=')
  expect(custom).toEqual([{ label: 'Design', match: 'docs.google.com' }])
  expect(groups(SEED.links, custom).map(g => g.label)).toEqual(['Design', 'Pull requests', 'Jira', 'Slack'])
})
