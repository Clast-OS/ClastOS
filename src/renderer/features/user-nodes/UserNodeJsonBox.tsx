interface Props {
  label: string
  value: string
  onChange: (value: string) => void
}

export function UserNodeJsonBox({ label, value, onChange }: Props) {
  return (
    <label className="block space-y-1">
      <span className="font-jetbrains text-[11px] uppercase text-text-secondary">{label}</span>
      <textarea value={value} onChange={(event) => onChange(event.target.value)} rows={5} className="w-full resize-y rounded-[6px] border border-borderColor bg-base p-2 font-jetbrains text-xs text-white outline-none" />
    </label>
  )
}
