interface Props {
  value: string
  tone?: 'error'
}

export function UserNodeRunOutput({ value, tone }: Props) {
  const color = tone === 'error' ? 'text-red-200' : 'text-[#CBD5E1]'
  return (
    <pre className={`max-h-72 overflow-auto rounded-[6px] bg-[#161B22] p-3 font-jetbrains text-xs ${color}`}>
      {value}
    </pre>
  )
}
