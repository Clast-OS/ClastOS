interface Props {
  label: string
  value: string
  onChange: (value: string) => void
}

export function UserNodeTextField({ label, value, onChange }: Props) {
  return (
    <label className="block space-y-1">
      <span className="font-jetbrains text-[11px] uppercase text-text-secondary">{label}</span>
      <input value={value} onChange={(event) => onChange(event.target.value)} className="w-full rounded-[6px] border border-borderColor bg-base px-2 py-2 font-jetbrains text-xs text-white outline-none" />
    </label>
  )
}
