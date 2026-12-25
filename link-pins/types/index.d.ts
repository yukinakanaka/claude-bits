export type LinkKind = 'pr' | 'github' | 'jira' | 'slack' | 'doc' | 'artifact' | 'other'

/** One link on the shared list, as the JSON file holds it. */
export type LinkItem = {
  id: string
  url: string
  /** What the pane shows; derived from the URL when absent. */
  title?: string
  kind: LinkKind
  note?: string
  /** ISO timestamp of the removal; a removed link stays a while so it can be put back. */
  removed?: string
  /** ISO timestamps. */
  created: string
  updated: string
}

/** The file on disk. */
export type LinkFile = { version: 1; links: LinkItem[] }

/** What the pane draws from: the file as last read. */
export type LinksView = {
  links: LinkItem[]
  /** The resolved data file path. */
  file: string
  /** Why the file could not be read, or null. */
  error: string | null
}

/** The input of the model's `link` tool (mcp__link-pins__link). */
export type LinkToolInput = {
  action: 'list' | 'add' | 'update' | 'remove'
  id?: string
  url?: string
  title?: string
  note?: string
}

declare module 'claude-code' {
  interface McpToolInputs {
    'mcp__link-pins__link': LinkToolInput
  }
  interface PluginState {
    'link-pins': {
      view: Shaped<LinksView | null>
      /** What is typed in the pane's add field. */
      draft: Shaped<string>
    }
  }
}
