import "@testing-library/jest-dom/vitest";
import { afterEach, vi } from "vitest";

// Radix modal layers lock the body with pointer-events: none. When a test
// unmounts while a dialog is still open, that lock can leak into the next
// test and make every later click fail, so reset it between tests.
afterEach(() => {
  if (typeof document !== "undefined") {
    document.body.style.pointerEvents = "";
  }
});

if (typeof window !== "undefined") {
  if (!HTMLElement.prototype.scrollIntoView) {
    HTMLElement.prototype.scrollIntoView = vi.fn();
  }
  if (!HTMLElement.prototype.hasPointerCapture) {
    HTMLElement.prototype.hasPointerCapture = vi.fn(() => false);
  }
  if (!HTMLElement.prototype.releasePointerCapture) {
    HTMLElement.prototype.releasePointerCapture = vi.fn();
  }

  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query: string) => {
      const maxWidth = Number(/max-width:\s*(\d+)px/.exec(query)?.[1]);
      return {
        matches: Number.isFinite(maxWidth) && window.innerWidth <= maxWidth,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      };
    },
  });
}
