import { useState, useEffect } from 'react';

export const useProjectsHomeSetup = () => {
    const [showHomeSetup, setShowHomeSetup] = useState(false);
    useEffect(() => {
        const checkHomePath = async () => {
            const homePath = await window.electronAPI.storeGet('projectsHomePath');
            if (!homePath) setShowHomeSetup(true);
        };
        checkHomePath();
    }, []);
    const handleHomeSetupComplete = async (path: string) => {
        await window.electronAPI.storeSet('projectsHomePath', path);
        setShowHomeSetup(false);
    };
    return { showHomeSetup, handleHomeSetupComplete };
};
