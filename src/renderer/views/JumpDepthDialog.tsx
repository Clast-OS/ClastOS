import React from 'react';

interface JumpDepthDialogProps {
    value: string;
    onChange: (value: string) => void;
    onSubmit: () => void;
}

const JumpDepthDialog: React.FC<JumpDepthDialogProps> = ({ value, onChange, onSubmit }) => (
    <form
        onSubmit={(event) => {
            event.preventDefault();
            onSubmit();
        }}
        className="absolute top-16 left-1/2 -translate-x-1/2 z-20 w-[280px] bg-surface/95 backdrop-blur-sm border border-borderColor rounded-[6px] p-3 shadow-xl"
    >
        <div className="text-[11px] font-inter text-text-primary mb-2">Jump to depth</div>
        <div className="flex items-center gap-2">
            <input
                autoFocus
                value={value}
                onChange={(event) => onChange(event.target.value)}
                className="flex-1 bg-base border border-borderColor rounded-[6px] px-3 py-2 text-sm text-white font-jetbrains outline-none focus:border-accentColor"
            />
            <button
                type="submit"
                className="px-3 py-2 bg-[#1D4ED8] text-white text-xs font-inter rounded-[6px]"
            >
                Go
            </button>
        </div>
    </form>
);

export default JumpDepthDialog;
