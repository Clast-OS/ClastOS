/* 
 * Agent Analysis:
 * - Designer state: Hardcoded text for Agent.
 * - Integration: Remains mostly static per designer specification but integrated as React component.
 */

import { Sparkles } from 'lucide-react';

export default function AgentBar() {
  return (
    <div className="h-10 bg-[#8B5CF6] flex items-center px-4 text-white shadow-[0_-4px_20px_rgba(139,92,246,0.15)] z-50 shrink-0">
      <Sparkles className="w-4 h-4 mr-2" />
      <span className="text-sm font-medium">Agent:</span>
      <span className="text-sm ml-2 opacity-90">I noticed you loaded 15/9-19. Would you like me to apply the standard North Sea fluid classification?</span>
      <div className="ml-auto flex gap-2">
        <button className="px-3 py-1 bg-white/20 hover:bg-white/30 rounded text-xs font-medium transition-colors cursor-pointer">Apply</button>
        <button className="px-3 py-1 hover:bg-white/10 rounded text-xs font-medium transition-colors cursor-pointer">Dismiss</button>
      </div>
    </div>
  );
}
