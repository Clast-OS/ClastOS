interface Props {
  activeTab: 'config' | 'save'
  onChange: (tab: 'config' | 'save') => void
}

export function WorkflowPropertiesTabs({ activeTab, onChange }: Props) {
  const cls = (tab: 'config' | 'save') => `rounded-[6px] px-3 py-1 text-xs ${activeTab === tab ? 'bg-slate-200 text-slate-900' : 'border border-[#1E2530] text-slate-300'}`
  return <div className="flex gap-2">
    <button type="button" className={cls('config')} onClick={() => onChange('config')}>Config</button>
    <button type="button" className={cls('save')} onClick={() => onChange('save')}>Save</button>
  </div>
}
