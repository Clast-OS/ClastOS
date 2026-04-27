interface Props {
  label: string
  value: string
  onChange: (value: string) => void
}

export function UserNodeTextField({ label, value, onChange }: Props) {
  return (
    <label className="block space-y-1">
      <span className="font-jetbrains text-[11px] uppercase text-[#94A3B8]">{label}</span>
      <input value={value} onChange={(event) => onChange(event.target.value)} className="w-full rounded-[6px] border border-[#30363D] bg-[#0D1117] px-2 py-2 font-jetbrains text-xs text-white outline-none" />
    </label>
  )
}
