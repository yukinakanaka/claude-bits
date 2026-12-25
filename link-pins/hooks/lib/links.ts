// The data layer: pure functions over the link list, no `$`. The pane, the
// tool and the command all go through these.
import type { LinkFile, LinkItem, LinkKind } from '../../types'

/** Built-in section headings; the order here is the order the pane shows them. */
export const KIND_LABEL: Record<LinkKind, string> = {
  pr: 'Pull requests',
  github: 'GitHub',
  jira: 'Jira',
  slack: 'Slack',
  doc: 'Docs',
  artifact: 'Artifact',
  other: 'Other',
}

export const KINDS = Object.keys(KIND_LABEL) as LinkKind[]

/** A section from the settings: links whose URL contains `match` are shown under `label`. */
export type CustomKind = { label: string; match: string }

/** Reads "Label=text in the URL, Label=other text"; entries missing either side are skipped. */
export const parseCustomKinds = (text: string): CustomKind[] =>
  text.split(',').flatMap(entry => {
    const at = entry.indexOf('=')
    if (at < 0) return []
    const label = entry.slice(0, at).trim()
    const match = entry.slice(at + 1).trim().toLowerCase()
    return label && match ? [{ label, match }] : []
  })

/** The heading a link is shown under: the first custom match, else its built-in kind. */
export const sectionOf = (l: LinkItem, custom: readonly CustomKind[] = []): string =>
  custom.find(c => l.url.toLowerCase().includes(c.match))?.label ?? KIND_LABEL[l.kind]

/** How many removed links the file keeps so they can be put back. */
export const KEEP_REMOVED = 20

export const isUrl = (v: unknown): v is string => typeof v === 'string' && /^https?:\/\/\S+$/i.test(v.trim())

const parse = (url: string): URL | null => {
  try {
    return new URL(url)
  } catch {
    return null
  }
}

/** What kind of link a URL is, from its host and path. */
export const kindOf = (url: string): LinkKind => {
  const u = parse(url)
  if (!u) return 'other'
  const host = u.hostname.toLowerCase()
  const path = u.pathname
  if (/\/pull\/\d+/.test(path) || /\/merge_requests\/\d+/.test(path) || /\/pull-requests\/\d+/.test(path)) return 'pr'
  if (/\/browse\/[A-Z][A-Z0-9]+-\d+/.test(path) || u.searchParams.has('selectedIssue') || /\/jira\//.test(path)) return 'jira'
  if (host === 'github.com' || host.endsWith('.github.com') || host === 'gist.github.com') return 'github'
  if (host === 'slack.com' || host.endsWith('.slack.com')) return 'slack'
  if (host === 'claude.ai' && /^\/(code\/)?artifact\//.test(path)) return 'artifact'
  if (
    host === 'docs.google.com' ||
    host === 'drive.google.com' ||
    host.endsWith('notion.so') ||
    host.endsWith('notion.site') ||
    /\/wiki\//.test(path) ||
    host.startsWith('confluence.') ||
    host === 'paper.dropbox.com' ||
    host === 'claude.ai'
  )
    return 'doc'
  return 'other'
}

/** A short name for a link without a title: owner/repo#12, ABC-123, the host and path. */
export const labelOf = (url: string): string => {
  const u = parse(url)
  if (!u) return url
  const pr = /^\/([^/]+)\/([^/]+)\/(?:pull|merge_requests|pull-requests)\/(\d+)/.exec(u.pathname.replace(/\/-\//, '/'))
  if (pr) return `${pr[1]}/${pr[2]}#${pr[3]}`
  if (kindOf(url) === 'github') {
    const [owner, repo, what, num] = u.pathname.split('/').filter(Boolean)
    if (owner && repo && what === 'issues' && num) return `${owner}/${repo}#${num}`
    if (owner && repo) return `${owner}/${repo}`
    if (owner) return owner
  }
  const issue = /\/browse\/([A-Z][A-Z0-9]+-\d+)/.exec(u.pathname)?.[1] ?? u.searchParams.get('selectedIssue')
  if (issue) return issue
  if (kindOf(url) === 'slack') {
    const channel = /\/archives\/([A-Z0-9]+)/.exec(u.pathname)?.[1]
    return channel ? `Slack ${channel}` : 'Slack'
  }
  if (kindOf(url) === 'artifact') return 'Artifact'
  const path = u.pathname.replace(/\/+$/, '')
  const short = path.length > 40 ? `${path.slice(0, 39)}…` : path
  return `${u.hostname.replace(/^www\./, '')}${short}`
}

export const titleOf = (l: LinkItem): string => l.title || labelOf(l.url)

export const emptyFile = (): LinkFile => ({ version: 1, links: [] })

/** Parses the file's text; throws with a readable reason on a bad file. */
export const parseFile = (text: string): LinkFile => {
  if (text.trim() === '') return emptyFile()
  const raw = JSON.parse(text) as unknown
  if (typeof raw !== 'object' || raw === null || !Array.isArray((raw as LinkFile).links)) {
    throw new Error('not a link-pins file (no "links" list)')
  }
  const links = (raw as LinkFile).links.filter(
    (l): l is LinkItem => typeof l === 'object' && l !== null && typeof l.id === 'string' && typeof l.url === 'string',
  )
  return {
    version: 1,
    // The kind always comes from the URL, so links saved before a kind existed sort into it.
    links: links.map(l => ({ ...l, kind: kindOf(l.url) })),
  }
}

/** Serializes, dropping the oldest removed links beyond KEEP_REMOVED. */
export const serialize = (file: LinkFile): string => {
  const removed = file.links
    .filter(l => l.removed)
    .sort((a, b) => (b.removed ?? '').localeCompare(a.removed ?? ''))
  const drop = new Set(removed.slice(KEEP_REMOVED).map(l => l.id))
  return JSON.stringify({ ...file, links: file.links.filter(l => !drop.has(l.id)) }, null, 2) + '\n'
}

export const newId = (taken: ReadonlySet<string>): string => {
  for (;;) {
    const bytes = new Uint8Array(4)
    crypto.getRandomValues(bytes)
    const id = Array.from(bytes, b => (b % 36).toString(36)).join('')
    if (!taken.has(id)) return id
  }
}

/** Fields a caller may set on add or update. Empty strings clear title and note. */
export type LinkPatch = { url?: string; title?: string; note?: string }

export const checkPatch = (p: LinkPatch): string | null => {
  if (p.url !== undefined && !isUrl(p.url)) return 'url must start with http:// or https://'
  return null
}

const applyPatch = (l: LinkItem, p: LinkPatch, nowIso: string): LinkItem => {
  const next: LinkItem = { ...l, updated: nowIso }
  if (p.url !== undefined) {
    next.url = p.url.trim()
    next.kind = kindOf(next.url)
  }
  for (const k of ['title', 'note'] as const) {
    const v = p[k]
    if (v === undefined) continue
    if (v.trim() === '') delete next[k]
    else next[k] = v.trim()
  }
  return next
}

/**
 * Adds a link. The same URL again is not a second row: it comes back (if it
 * was removed) and takes the new title or note.
 */
export const addLink = (
  file: LinkFile,
  p: LinkPatch & { url: string },
  nowIso: string,
): { file: LinkFile; link: LinkItem } => {
  const url = p.url.trim()
  const same = file.links.find(l => l.url === url)
  if (same) {
    const { removed: _gone, ...rest } = same
    const link = applyPatch(rest, p, nowIso)
    return { file: { ...file, links: file.links.map(l => (l.id === same.id ? link : l)) }, link }
  }
  const id = newId(new Set(file.links.map(l => l.id)))
  const link = applyPatch({ id, url, kind: kindOf(url), created: nowIso, updated: nowIso }, p, nowIso)
  return { file: { ...file, links: [...file.links, link] }, link }
}

/** Finds by exact id, then by a unique id prefix. */
export const findLink = (file: LinkFile, ref: string): LinkItem | string => {
  const exact = file.links.find(l => l.id === ref)
  if (exact) return exact
  const hits = file.links.filter(l => l.id.startsWith(ref))
  const [only] = hits
  if (hits.length === 1 && only) return only
  return hits.length === 0 ? `no link with id ${ref}` : `id ${ref} is ambiguous`
}

export const updateLink = (file: LinkFile, id: string, p: LinkPatch, nowIso: string): LinkFile => ({
  ...file,
  links: file.links.map(l => (l.id === id ? applyPatch(l, p, nowIso) : l)),
})

/** Marks a link removed (`true`) or puts it back (`false`). */
export const setRemoved = (file: LinkFile, id: string, removed: boolean, nowIso: string): LinkFile => ({
  ...file,
  links: file.links.map(l => {
    if (l.id !== id) return l
    const { removed: _gone, ...rest } = l
    return removed ? { ...rest, removed: nowIso, updated: nowIso } : { ...rest, updated: nowIso }
  }),
})

// ---- Selectors ------------------------------------------------------------

export type Groups = { label: string; links: LinkItem[] }[]

/** Live links by section, custom sections first, newest first within each, empty ones left out. */
export const groups = (links: readonly LinkItem[], custom: readonly CustomKind[] = []): Groups =>
  [...new Set([...custom.map(c => c.label), ...Object.values(KIND_LABEL)])]
    .map(label => ({
      label,
      links: links
        .filter(l => !l.removed && sectionOf(l, custom) === label)
        .sort((a, b) => b.created.localeCompare(a.created)),
    }))
    .filter(g => g.links.length > 0)

/** The most recently removed links, newest first. */
export const removedLinks = (links: readonly LinkItem[], count = 5): LinkItem[] =>
  links
    .filter(l => l.removed)
    .sort((a, b) => (b.removed ?? '').localeCompare(a.removed ?? ''))
    .slice(0, count)

/** One line per link, for the tool and the command. */
export const describe = (l: LinkItem, custom: readonly CustomKind[] = []): string =>
  [`[${l.id}]`, sectionOf(l, custom), titleOf(l), `<${l.url}>`, l.note ? `— ${l.note}` : '', l.removed ? '(removed)' : '']
    .filter(Boolean)
    .join(' ')

/** Splits "<url> [title…]" or "[title…] <url>" into a link and its title. */
export const parseAdd = (args: string): (LinkPatch & { url: string }) | string => {
  const words = args.trim().split(/\s+/).filter(Boolean)
  const url = words.find(isUrl)
  if (!url) return 'link-pins: add needs a URL (http:// or https://)'
  const title = words.filter(w => w !== url).join(' ')
  return title ? { url, title } : { url }
}
