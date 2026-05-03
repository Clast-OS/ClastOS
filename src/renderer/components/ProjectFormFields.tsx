import React from 'react';

interface ProjectFormFieldsProps {
    name: string;
    location: string;
    onNameChange: (name: string) => void;
    onBrowse: () => void;
}

const ProjectFormFields: React.FC<ProjectFormFieldsProps> = ({ name, location, onNameChange, onBrowse }) => (
    <div className="space-y-4">
        <div className="space-y-1.5">
            <label className="text-sm text-text-secondary font-inter">Project Name</label>
            <input className="w-full bg-base border border-borderColor rounded-[6px] px-3 py-2 text-sm focus:outline-none focus:border-accentColor transition-colors" value={name} onChange={(e) => onNameChange(e.target.value)} placeholder="my-exploration-project" />
        </div>
        <div className="space-y-1.5">
            <label className="text-sm text-text-secondary font-inter">Location</label>
            <div className="flex gap-2">
                <input className="flex-1 bg-base border border-borderColor rounded-[6px] px-3 py-2 text-sm focus:outline-none focus:border-accentColor" value={location} readOnly placeholder="Select base directory..." />
                <button onClick={onBrowse} className="bg-elevated hover:bg-borderColor border border-borderColor rounded-[6px] px-3 py-1 text-sm transition-colors">Browse</button>
            </div>
        </div>
    </div>
);

export default ProjectFormFields;
