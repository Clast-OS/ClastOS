import Toolbar from './Toolbar';
import SidePanel from './SidePanel';
import StatusBar from './StatusBar';
import { AgentPanel } from '../../agent/components/AgentPanel';
import { LoadingPanel } from '../../loading/components/LoadingPanel';
import { ImportWizardPanel } from '../../import-wizard';

interface MainLayoutProps {
    children: React.ReactNode;
}

const MainLayout: React.FC<MainLayoutProps> = ({ children }) => {
    return (
        <div className="flex flex-col h-screen w-screen overflow-hidden bg-base text-white font-inter">
            {/* Top Toolbar */}
            <Toolbar />

            <div className="flex flex-1 overflow-hidden">
                {/* Left Side Panel */}
                <SidePanel />

                {/* Main Content Area */}
                <main className="flex-1 overflow-hidden relative border-t border-borderColor">
                    {children}
                    <AgentPanel />
                    <LoadingPanel />
                    <ImportWizardPanel />
                </main>
            </div>

            {/* Bottom Status Bar */}
            <StatusBar />
        </div>
    );
};

export default MainLayout;
