import React from 'react';

type Props = { children: React.ReactNode };
type State = { error: Error | null };

/** Always show an actionable message instead of leaving the React root blank. */
export default class RootErrorBoundary extends React.Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('AVIGEN render error:', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    const message = this.state.error.message || 'An unexpected frontend error occurred.';
    return (
      <main
        role="alert"
        style={{
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          background: '#F5F5F3',
          color: '#111',
          padding: 24,
          fontFamily: 'system-ui, sans-serif',
        }}
      >
        <section
          style={{
            maxWidth: 620,
            width: '100%',
            border: '1px solid #E4E0D6',
            background: '#fff',
            padding: 30,
            borderRadius: 22,
            boxShadow: '0 16px 48px #0001',
          }}
        >
          <strong style={{ fontSize: 25 }}>AVIGEN couldn't display this page.</strong>
          <p style={{ color: '#666', lineHeight: 1.7 }}>
            A frontend component encountered an error. Copy the message below when reporting the
            problem.
          </p>
          <pre
            style={{
              whiteSpace: 'pre-wrap',
              overflowWrap: 'anywhere',
              background: '#F5F5F3',
              padding: 16,
              borderRadius: 12,
            }}
          >
            {message}
          </pre>
          <p style={{ color: '#666' }}>
            Check the browser console with F12 → Console and check the PowerShell window running{' '}
            <code>npm run dev</code>.
          </p>
          <button
            onClick={() => window.location.reload()}
            style={{
              marginTop: 10,
              color: '#fff',
              background: '#111',
              padding: '12px 20px',
              border: 0,
              borderRadius: 13,
              cursor: 'pointer',
            }}
          >
            Reload AVIGEN
          </button>
        </section>
      </main>
    );
  }
}
