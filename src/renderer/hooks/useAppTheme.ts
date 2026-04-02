import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '../shared/stores/appStore';

export function useAppTheme() {
    const { currentView, setCurrentView } = useAppStore(
        useShallow((s) => ({ currentView: s.currentView, setCurrentView: s.setCurrentView })),
    );
    return { currentView, setCurrentView };
}
