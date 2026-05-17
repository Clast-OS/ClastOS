// @vitest-environment jsdom
import { vi } from 'vitest'
import userEvent from '@testing-library/user-event'
import { render, screen, waitFor } from '../../../test-utils'
import type { SlashCommand } from '../slashCommands'
import { AgentComposer } from './AgentComposer'

vi.mock('../slashCommands', () => ({
  listSlashCommands: vi.fn(async () => [
    { trigger: '/VShale_for_CRAIGS', type: 'SOP', desc: 'Runs VShale for CRAIGS' },
    { trigger: '/wells', type: 'Object', desc: 'List wells' },
  ]),
  filterSlashCommands: (commands: SlashCommand[], query: string) => {
    const match = /(?:^|\s)(\/[A-Za-z0-9_.:-]*)$/.exec(query)
    const needle = match?.[1].slice(1).toLowerCase() ?? ''
    return commands.filter((command) => command.trigger.toLowerCase().includes(needle))
  },
  hasSlashCommand: (text: string) => /(?:^|\s)\/[A-Za-z0-9_.:-]*$/.test(text),
  insertSlashCommand: (text: string, trigger: string) => text.replace(/(^|\s)\/[A-Za-z0-9_.:-]*$/, `$1${trigger} `),
}))

describe('AgentComposer slash commands', () => {
  it('shows filtered slash commands and inserts the selected trigger', async () => {
    const user = userEvent.setup()
    const onSend = vi.fn(async () => undefined)
    render(<AgentComposer disabled={false} busy={false} onCancel={vi.fn()} onSend={onSend} />)

    await user.type(screen.getByRole('textbox'), '/VSh')
    await user.click(await screen.findByText('/VShale_for_CRAIGS'))

    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('/VShale_for_CRAIGS ')
    expect(onSend).not.toHaveBeenCalled()
  })

  it('inserts slash commands into embedded prompt text', async () => {
    const user = userEvent.setup()
    const onSend = vi.fn(async () => undefined)
    render(<AgentComposer disabled={false} busy={false} onCancel={vi.fn()} onSend={onSend} />)

    await user.type(screen.getByRole('textbox'), 'list /w')
    await user.keyboard('{Enter}')

    await waitFor(() => {
      expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('list /wells ')
    })
    expect(onSend).not.toHaveBeenCalled()
  })
})
