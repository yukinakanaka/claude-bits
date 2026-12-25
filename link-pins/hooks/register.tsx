// link-pins: wires the data layer (lib/) to its front ends (views/, features/).
import type { Register } from 'claude-code'

import { registerCommandHooks, registerCommands } from './features/commands'
import { registerTool, registerToolHook } from './features/link-tool'
import { configure, getCtx } from './lib/session'
import { refresh } from './lib/store'
import { registerPane } from './views/links-pane'

export const register: Register = (on, options) => {
  configure(options)

  on('session.start', async ($, e, next) => {
    await registerCommands($)
    await registerTool($)

    const c = await getCtx($)
    await refresh($, c.cfg, c.ticker, true)
    $.clock.every(c.cfg.pollMs, () => {
      void refresh($, c.cfg, c.ticker).catch(err => $.ui.log(`link-pins: ${String(err)}`, { to: 'debug' }))
    })

    return next(e)
  })

  registerCommandHooks(on)
  registerToolHook(on)
  registerPane(on)
}
