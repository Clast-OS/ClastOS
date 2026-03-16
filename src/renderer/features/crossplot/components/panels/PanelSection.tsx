import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

interface PanelSectionProps {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
  badge?: React.ReactNode;
}

export function PanelSection({ title, defaultOpen = true, children, badge }: PanelSectionProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  
  return (
    <div className="border-b border-slate-800/50">
      <button 
        className="w-full flex items-center px-4 py-2.5 text-xs font-semibold tracking-wider text-slate-400 hover:text-slate-200 transition-colors uppercase cursor-pointer"
        onClick={() => setIsOpen(!isOpen)}
      >
        {isOpen ? <ChevronDown className="w-3 h-3 mr-2" /> : <ChevronRight className="w-3 h-3 mr-2" />}
        {title}
        {badge && <span className="ml-auto bg-slate-800 text-slate-300 px-1.5 py-0.5 rounded text-[10px]">{badge}</span>}
      </button>
      {isOpen && <div className="px-4 pb-3 pt-1">{children}</div>}
    </div>
  );
}
