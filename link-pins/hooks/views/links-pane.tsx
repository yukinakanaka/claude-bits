// The side pane: the links grouped by kind (Pull requests, GitHub, Jira, Slack,
// Docs, Other), each a clickable link with a × that removes it, and a field
// that adds one. A removed link stays in the file; /link-pins undo puts it back.
import { atom, read, update } from 'claude-code'
import type { On } from 'claude-code'

import type { LinkItem } from '../../types'
import { currentCtx } from '../lib/session'
import { add, setGone } from '../lib/actions'
import { groups, parseAdd, titleOf } from '../lib/links'

// The same reference lib/store.ts writes; the state scan reads it per file.
const view = atom({ plugin: 'link-pins', key: 'view' } as const, null, { shape: 'view-1' })
// What is typed in the add field, kept so a redraw does not wipe it.
const draft = atom({ plugin: 'link-pins', key: 'draft' } as const, '', { shape: 'draft-1' })

export const PANE_ID = 'link-pins'
export const PANE_TITLE = 'Links'

export function registerPane(on: On) {
  on('ui.render', { component: 'Pane', requestId: PANE_ID }, async ($, e) => {
    const { Box, Text, Button, Input, Link } = $.ui.resolve(e)
    const v = await read($, view)
    const typed = await read($, draft)
    const width = Math.max(20, e.props.bodyColumns)

    if (v === null) return <Text dimColor>Loading the links…</Text>
    if (v.error !== null) {
      return (
        <Box flexDirection="column">
          <Text color="error">Cannot read {v.file}</Text>
          <Text dimColor>{v.error}</Text>
        </Box>
      )
    }

    const ctx = currentCtx()
    const toast = (msg: string) => {
      if (msg.startsWith('link-pins:')) void $.ui.toast(msg)
    }
    // The pane has no Removed list, so the toast says how to get a link back.
    const removeLink = (l: LinkItem) => () => {
      if (!ctx) return
      void setGone($, ctx, l.id, true).then(msg =>
        msg.startsWith('link-pins:') ? $.ui.toast(msg) : $.ui.toast(`Removed ${titleOf(l)}. /link-pins undo ${l.id} puts it back.`),
      )
    }
    const typeDraft = (text: string) => {
      void update($, draft, () => text)
    }
    const addLink = (text: string) => {
      if (text.trim() === '') return
      const parsed = parseAdd(text)
      if (typeof parsed === 'string') return void $.ui.toast(parsed)
      void update($, draft, () => '')
      if (ctx) void add($, ctx, parsed).then(toast)
    }

    const row = (l: LinkItem) => (
      <Box key={l.id} flexDirection="row" width={width} columnGap={1}>
        <Box flexGrow={1} flexShrink={1} minWidth={0}>
          <Text wrap="truncate-end">
            <Text dimColor>• </Text>
            <Link href={l.url} label={titleOf(l)} />
            {l.note ? <Text dimColor> {l.note}</Text> : null}
          </Text>
        </Box>
        {/* The title takes the free width, so × lines up at the right edge. */}
        <Box flexShrink={0}>
          <Button key={`rm-${l.id}`} label="×" onPress={removeLink(l)} />
        </Box>
      </Box>
    )

    const live = groups(v.links, ctx?.cfg.customKinds)

    return (
      <Box flexDirection="column">
        {live.length === 0 ? <Text dimColor>No links yet. Paste one below.</Text> : null}
        {live.map(g => (
          <Box key={g.label} flexDirection="column" marginBottom={1}>
            <Text bold>{g.label}</Text>
            {g.links.map(row)}
          </Box>
        ))}
        <Input key="add" placeholder="Paste a URL (a title after it is optional)" submitLabel="add" value={typed} onInput={typeDraft} onSubmit={addLink} />
      </Box>
    )
  })
}
