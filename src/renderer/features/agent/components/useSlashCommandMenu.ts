import { useEffect, useMemo, useState, type KeyboardEvent } from 'react'
import {
  filterSlashCommands, hasSlashCommand, listSlashCommands, type SlashCommand,
} from '../slashCommands'

export function useSlashCommandMenu(
  value: string,
  setValue: (value: string) => void,
  onSend: (message: string) => Promise<void>,
  disabled: boolean,
) {
  const [allCommands, setAllCommands] = useState<SlashCommand[]>([])
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const active = hasSlashCommand(value) && !disabled
  const commands = useMemo(() => filterSlashCommands(allCommands, value), [allCommands, value])

  useEffect(() => {
    setOpen(active)
    if (!active) return
    let cancelled = false
    const load = () => {
      void listSlashCommands().then((rows) => {
        if (!cancelled) setAllCommands(rows)
      }).catch(() => {
        if (!cancelled) setAllCommands([])
      })
    }
    load()
    const timer = window.setInterval(load, 30_000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [active])

  useEffect(() => {
    setActiveIndex(0)
  }, [value])

  const choose = (command: SlashCommand | undefined) => {
    if (!command) return
    setValue('')
    setOpen(false)
    void onSend(command.trigger)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!open || commands.length === 0) return false
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((index) => (index + 1) % commands.length)
      return true
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((index) => (index - 1 + commands.length) % commands.length)
      return true
    }
    if (event.key === 'Enter' && !event.metaKey && !event.ctrlKey) {
      event.preventDefault()
      choose(commands[activeIndex])
      return true
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      setOpen(false)
      return true
    }
    return false
  }

  return { activeIndex, choose, commands, onKeyDown, open, setActiveIndex }
}
