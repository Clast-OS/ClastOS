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
  filterSlashCommands: (commands: SlashCommand[], query: string) =>
    commands.filter((command) => command.trigger.toLowerCase().includes(query.slice(1).toLowerCase())),
}))

describe('AgentComposer slash commands', () => {
  it('shows filtered slash commands and executes the selected trigger', async () => {
    const user = userEvent.setup()
    const onSend = vi.fn(async () => undefined)
    render(<AgentComposer disabled={false} busy={false} onCancel={vi.fn()} onSend={onSend} />)

    await user.type(screen.getByRole('textbox'), '/VSh')
    await user.click(await screen.findByText('/VShale_for_CRAIGS'))

    await waitFor(() => {
      expect(onSend).toHaveBeenCalledWith('/VShale_for_CRAIGS')
    })
  })
})
