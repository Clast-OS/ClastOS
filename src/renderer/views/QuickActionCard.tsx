import React from 'react';
import { LucideIcon } from 'lucide-react';

interface QuickActionCardProps {
    icon: LucideIcon;
    title: string;
    description: string;
    iconBgClass: string;
    iconColorClass: string;
    enabled?: boolean;
    onClick?: () => void;
    children?: React.ReactNode;
}

const QuickActionCard: React.FC<QuickActionCardProps> = ({
    icon: Icon,
    title,
    description,
    iconBgClass,
    iconColorClass,
    enabled = true,
    onClick,
    children,
}) => (
    <button
        onClick={onClick}
        disabled={!enabled}
        className={`group flex flex-col p-6 bg-[#161B22] border border-[#30363D] hover:border-[#3B82F6] rounded-xl text-left transition-all hover:bg-[#1C2128] ${!enabled ? 'opacity-50 cursor-not-allowed grayscale' : ''}`}
    >
        <div className={`${iconBgClass} p-2.5 rounded-lg w-fit mb-4 ${enabled ? 'transition-colors' : ''}`}>
            {children || <Icon className={`${iconColorClass} w-6 h-6`} />}
        </div>
        <div className="text-white font-bold mb-1">{title}</div>
        <p className="text-[#94A3B8] text-[11px] leading-relaxed">{description}</p>
    </button>
);

export default QuickActionCard;
