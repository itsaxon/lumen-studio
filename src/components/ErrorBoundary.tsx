import { Component, type ErrorInfo, type ReactNode } from "react";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

/**
 * Last-resort crash guard: a render error anywhere in the tree shows a
 * recoverable message instead of a blank white page.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[Lumen] 渲染错误:", error, info.componentStack);
  }

  private handleReload = () => {
    window.location.reload();
  };

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <div
        role="alert"
        className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background px-6 text-center text-foreground"
      >
        <h1 className="font-display text-2xl">页面遇到了意外错误</h1>
        <p className="max-w-md text-sm text-muted-foreground">
          应用渲染时发生异常。你的本地作品文件不受影响，重新加载通常即可恢复。
        </p>
        <pre className="frost-track max-w-lg overflow-x-auto rounded-lg p-3 text-left font-mono text-xs text-muted-foreground">
          {error.message}
        </pre>
        <button
          type="button"
          onClick={this.handleReload}
          className="frost-pill rounded-full px-5 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-[var(--frost-pill-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
        >
          重新加载
        </button>
      </div>
    );
  }
}
