import { X, Plus, LayoutPanelLeft, Layers, PictureInPicture2, Maximize } from 'lucide-react';

export default function TabBar({ activeState, setActiveState, layout, setLayout }: any) {
  return (
    <div className="h-9 bg-[#1A1D27] flex items-center border-b border-slate-800 select-none shrink-0">
      <div className="flex items-center h-full px-4 border-r border-slate-800 bg-[#0F1117] text-slate-200 text-xs font-medium min-w-[140px] group cursor-pointer">
        <span className="truncate">NEU vs DEN</span>
        <X className="w-3 h-3 ml-auto opacity-50 hover:opacity-100" />
      </div>
      <div className="flex items-center h-full px-4 border-r border-slate-800 text-slate-500 hover:text-slate-300 hover:bg-[#1A1D27]/80 text-xs font-medium min-w-[140px] cursor-pointer transition-colors">
        <span className="truncate">GR vs RT</span>
        <X className="w-3 h-3 ml-auto opacity-50 hover:opacity-100" />
      </div>
      <button 
        className="h-full px-3 text-slate-500 hover:text-slate-300 hover:bg-[#1A1D27]/80 transition-colors cursor-pointer"
        onClick={() => setActiveState(activeState === 'empty' ? 'active' : 'empty')}
        title="Toggle Empty/Active State (for demo)"
      >
        <Plus className="w-4 h-4" />
      </button>

      <div className="ml-auto flex items-center pr-2 gap-1">
        <button 
          className={`p-1.5 rounded cursor-pointer ${layout === 'standalone' ? 'bg-slate-800 text-slate-200' : 'text-slate-500 hover:text-slate-300'}`}
          onClick={() => setLayout('standalone')}
          title="Standalone View"
        >
          <Maximize className="w-4 h-4" />
        </button>
        <button 
          className={`p-1.5 rounded cursor-pointer ${layout === 'split' ? 'bg-slate-800 text-slate-200' : 'text-slate-500 hover:text-slate-300'}`}
          onClick={() => setLayout('split')}
          title="Split View"
        >
          <LayoutPanelLeft className="w-4 h-4" />
        </button>
        <button 
          className={`p-1.5 rounded cursor-pointer ${layout === 'overlay' ? 'bg-slate-800 text-slate-200' : 'text-slate-500 hover:text-slate-300'}`}
          onClick={() => setLayout('overlay')}
          title="Overlay View"
        >
          <Layers className="w-4 h-4" />
        </button>
        <button 
          className={`p-1.5 rounded cursor-pointer ${layout === 'floating' ? 'bg-slate-800 text-slate-200' : 'text-slate-500 hover:text-slate-300'}`}
          onClick={() => setLayout('floating')}
          title="Floating Window"
        >
          <PictureInPicture2 className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
