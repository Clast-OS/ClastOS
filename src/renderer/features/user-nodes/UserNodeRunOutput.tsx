interface Props {
  value: string
  tone?: 'error'
}

export function UserNodeRunOutput({ value, tone }: Props) {
  const color = tone === 'error' ? 'text-red-200' : 'text-text-primary'
  return (
    <pre className={`max-h-[36vh] overflow-auto rounded-[6px] bg-surface p-3 font-jetbrains text-xs ${color}`}>
      {value}
    </pre>
  )
}
