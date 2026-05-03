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
        className={`group flex flex-col p-6 bg-surface border border-borderColor hover:border-accentColor rounded-xl text-left transition-all hover:bg-surface ${!enabled ? 'opacity-50 cursor-not-allowed grayscale' : ''}`}
    >
        <div className={`${iconBgClass} p-2.5 rounded-lg w-fit mb-4 ${enabled ? 'transition-colors' : ''}`}>
            {children || <Icon className={`${iconColorClass} w-6 h-6`} />}
        </div>
        <div className="text-white font-bold mb-1">{title}</div>
        <p className="text-text-secondary text-[11px] leading-relaxed">{description}</p>
    </button>
);

export default QuickActionCard;
