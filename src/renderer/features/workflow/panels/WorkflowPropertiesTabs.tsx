interface Props {
  activeTab: 'config' | 'save'
  onChange: (tab: 'config' | 'save') => void
  configLabel?: string
  saveLabel?: string
}

export function WorkflowPropertiesTabs({
  activeTab,
  onChange,
  configLabel = 'Config',
  saveLabel = 'Save',
}: Props) {
  const cls = (tab: 'config' | 'save') =>
    `border-b-2 px-1 pb-3 pt-1 text-sm font-semibold tracking-[0.24em] uppercase transition-colors ${
      activeTab === tab
        ? 'border-accentColor text-white'
        : 'border-transparent text-slate-500 hover:text-slate-300'
    }`

  return (
    <div className="border-b border-elevated">
      <div className="flex gap-6">
        <button type="button" className={cls('config')} onClick={() => onChange('config')}>
          {configLabel}
        </button>
        <button type="button" className={cls('save')} onClick={() => onChange('save')}>
          {saveLabel}
        </button>
      </div>
    </div>
  )
}
