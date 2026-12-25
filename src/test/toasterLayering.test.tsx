import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const toasterPropsSpy = vi.fn();

vi.mock("lenis", () => ({
  default: class MockLenis {
    raf() {}
    start() {}
    stop() {}
    destroy() {}
  },
}));

vi.mock("sonner", () => ({
  Toaster: (props: Record<string, unknown>) => {
    toasterPropsSpy(props);
    return <div data-testid="mock-sonner-toaster" />;
  },
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

vi.mock("@/services/api", async () => {
  const actual = await vi.importActual<typeof import("@/services/api")>("@/services/api");
  return {
    ...actual,
    fetchGallery: vi.fn(async () => ({
      items: [],
      albums: [],
      tags: [],
      stats: {
        publicBytes: 0,
        privateBytes: 0,
        totalBytes: 0,
        itemCount: 0,
        publicItemCount: 0,
        largestFileBytes: 0,
        warnings: [],
      },
    })),
    fetchStudioProviders: vi.fn(async () => ({ providers: [], authorMode: false })),
    fetchTasks: vi.fn(async () => []),
  };
});

import App from "@/App";

describe("Global Toaster layering and duration", () => {
  it("mounts Toaster outside the isolate stacking context with a unified 3000ms duration", () => {
    toasterPropsSpy.mockClear();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { container, getByTestId } = render(
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>,
    );

    const isolatedShell = container.querySelector(".isolate");
    const toaster = getByTestId("mock-sonner-toaster");

    expect(isolatedShell).not.toBeNull();
    expect(isolatedShell?.contains(toaster)).toBe(false);
    expect(toasterPropsSpy).toHaveBeenCalled();

    const lastProps = toasterPropsSpy.mock.calls.at(-1)?.[0] as {
      duration?: number;
      toastOptions?: { duration?: number };
    };
    expect(lastProps.duration).toBe(3000);
    expect(lastProps.toastOptions?.duration).toBe(3000);
  });
});
