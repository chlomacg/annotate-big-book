import { Component } from 'react';

/** Shows what broke instead of leaving a blank page. */
export class ErrorBoundary extends Component<{ children: React.ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main role="alert" className="mx-auto flex max-w-md flex-col gap-3 px-4 py-16 font-sans">
        <h1 className="text-xl font-bold">This page crashed</h1>
        <p>Something in the app failed while drawing this page. Reloading usually fixes it.</p>
        <p className="rounded-md bg-muted p-3 text-sm break-words">{this.state.error.message}</p>
        <button type="button" className="cursor-pointer self-start underline" onClick={() => window.location.reload()}>
          Reload the page
        </button>
      </main>
    );
  }
}
