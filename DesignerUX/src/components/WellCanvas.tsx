import { Layers } from 'lucide-react';

export default function WellCanvas({ layout, hasSelection, activeTheme }: { layout: string, hasSelection: boolean, activeTheme?: string }) {
  const getThemeColors = (theme: string) => {
    switch (theme) {
      case 'Deuteranopia safe': return ['#E69F00', '#56B4E9', '#009E73', '#F0E442', '#0072B2'];
      case 'Dark High Contrast': return ['#00FF00', '#00FFFF', '#FF00FF', '#FFFF00', '#FF0000'];
      case 'North Sea conventions': return ['#10b981', '#f59e0b', '#3b82f6', '#ef4444', '#8b5cf6'];
      case 'Gulf of Mexico conventions': return ['#f43f5e', '#06b6d4', '#eab308', '#10b981', '#a855f7'];
      default: return ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#a855f7'];
    }
  };
  const themeColors = getThemeColors(activeTheme || 'Dark');

  return (
    <div className={`flex-1 flex flex-col bg-[#13161E] border-r border-slate-800 ${layout === 'overlay' ? 'w-full' : ''}`}>
      <div className="h-9 bg-[#1A1D27] border-b border-slate-800 flex items-center px-4 text-xs font-medium text-slate-400 shrink-0">
        <Layers className="w-4 h-4 mr-2" />
        Well Canvas (Cmd+2)
      </div>
      
      <div className="flex-1 flex flex-row overflow-hidden relative p-4 gap-4">
        {/* Depth Track */}
        <div className="w-16 flex flex-col border-r border-slate-800 pr-2">
          <div className="h-8 text-[10px] text-slate-500 text-center border-b border-slate-800 mb-2">DEPTH<br/>m</div>
          <div className="flex-1 relative">
            {[3000, 3050, 3100, 3150, 3200].map(d => (
              <div key={d} className="absolute w-full text-center text-[10px] text-slate-400" style={{ top: `${(d - 3000) / 2}%` }}>
                {d}
              </div>
            ))}
          </div>
        </div>

        {/* GR Track */}
        <div className="flex-1 flex flex-col border border-slate-800 bg-[#0F1117] relative">
          <div className="h-8 flex items-center justify-between px-2 border-b border-slate-800 text-[10px] font-mono" style={{ color: themeColors[0] }}>
            <span>0</span>
            <span>GR (GAPI)</span>
            <span>150</span>
          </div>
          <div className="flex-1 relative overflow-hidden">
            {/* Grid */}
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="absolute top-0 bottom-0 border-l border-slate-800/50" style={{ left: `${i * 20}%` }}></div>
            ))}
            {/* Mock Log Curve */}
            <svg className="w-full h-full" preserveAspectRatio="none" viewBox="0 0 100 100">
              <polyline 
                points="20,0 25,5 15,10 30,15 40,20 20,25 10,30 15,35 80,40 85,45 75,50 80,55 20,60 25,65 15,70 30,75 40,80 20,85 10,90 15,95 20,100" 
                fill="none" 
                stroke={themeColors[0]} 
                strokeWidth="1" 
                vectorEffect="non-scaling-stroke"
              />
            </svg>

            {/* Linked Selection Highlight */}
            {hasSelection && (
              <div className="absolute left-0 right-0 bg-purple-500/20 border-y border-purple-500/50" style={{ top: '38%', height: '18%' }}>
                <div className="absolute -left-16 top-0 bottom-0 w-16 flex items-center justify-center">
                  <div className="w-1 h-full bg-purple-500 rounded-l"></div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* RES Track */}
        <div className="flex-1 flex flex-col border border-slate-800 bg-[#0F1117] relative">
          <div className="h-8 flex items-center justify-between px-2 border-b border-slate-800 text-[10px] font-mono" style={{ color: themeColors[3] }}>
            <span>0.2</span>
            <span>RT (OHMM)</span>
            <span>2000</span>
          </div>
          <div className="flex-1 relative overflow-hidden">
            {/* Grid */}
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="absolute top-0 bottom-0 border-l border-slate-800/50" style={{ left: `${i * 20}%` }}></div>
            ))}
            {/* Mock Log Curve */}
            <svg className="w-full h-full" preserveAspectRatio="none" viewBox="0 0 100 100">
              <polyline 
                points="80,0 75,5 85,10 70,15 60,20 80,25 90,30 85,35 20,40 15,45 25,50 20,55 80,60 75,65 85,70 70,75 60,80 80,85 90,90 85,95 80,100" 
                fill="none" 
                stroke={themeColors[3]} 
                strokeWidth="1" 
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            
            {/* Linked Selection Highlight */}
            {hasSelection && (
              <div className="absolute left-0 right-0 bg-purple-500/20 border-y border-purple-500/50" style={{ top: '38%', height: '18%' }}></div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
