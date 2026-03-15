import React from 'react';
import { Database } from 'lucide-react';

const ProjectHome: React.FC = () => {
    return (
        <div className="h-full w-full flex flex-col items-center justify-center bg-[#0D1117] p-8">
            <div className="max-w-md text-center space-y-6 animate-in fade-in duration-700">
                <div className="w-20 h-20 bg-[#161B22] rounded-3xl flex items-center justify-center border border-[#30363D] mx-auto shadow-2xl">
                    <Database size={32} className="text-[#3B82F6] opacity-40" />
                </div>
                <div className="space-y-2">
                    <h2 className="text-xl font-medium text-[#F0F4F8] font-inter">Empty Canvas</h2>
                    <p className="text-sm text-[#64748B] font-inter leading-relaxed">
                        Drop LAS files anywhere to populate the project database.
                        Select curves from the project browser to begin visualization.
                    </p>
                </div>
            </div>
        </div>
    );
};

export default ProjectHome;
