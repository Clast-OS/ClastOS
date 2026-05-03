import { createRoot } from 'react-dom/client';
import App from './App';
import { ThemeProvider } from './components/ThemeProvider';
import './index.css';

import React from 'react';
import { useCanvasStore } from './stores/canvasStore';

// Flush any pending dirty canvases to the backend before the window closes.
// The debounced markDirty timer may still be pending at this point.
window.addEventListener('beforeunload', () => {
    void useCanvasStore.getState().saveCanvasesToDB();
});

class ErrorBoundary extends React.Component<any, any> {
  constructor(props: any) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error: any) {
    return { hasError: true, error };
  }
  componentDidCatch(error: any, errorInfo: any) {
    console.error('React ErrorBoundary Caught Error:', error, errorInfo);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{ color: 'red', padding: '20px', fontFamily: 'monospace', background: '#220000', height: '100vh', width: '100vw', whiteSpace: 'pre-wrap' }}>
          <h2>Unhandled React Crash</h2>
          {this.state.error?.toString()}
          <br/>
          {this.state.error?.stack}
        </div>
      );
    }
    return this.props.children;
  }
}

const container = document.getElementById('root');
if (!container) throw new Error('Failed to find the root element');
const root = createRoot(container);

root.render(
    <ErrorBoundary>
        <ThemeProvider>
            <App />
        </ThemeProvider>
    </ErrorBoundary>
);
