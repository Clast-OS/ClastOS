interface Props {
  label: string
  value: string
  onChange: (value: string) => void
}

export function UserNodeJsonBox({ label, value, onChange }: Props) {
  return (
    <label className="block space-y-1">
      <span className="font-jetbrains text-[11px] uppercase text-[#94A3B8]">{label}</span>
      <textarea value={value} onChange={(event) => onChange(event.target.value)} rows={5} className="w-full resize-y rounded-[6px] border border-[#30363D] bg-[#0D1117] p-2 font-jetbrains text-xs text-white outline-none" />
    </label>
  )
}
