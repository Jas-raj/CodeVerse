import "@testing-library/jest-dom/vitest";

import {
  afterEach,
  vi,
} from "vitest";

import {
  cleanup,
} from "@testing-library/react";

afterEach(() => {
  cleanup();

  localStorage.clear();
  sessionStorage.clear();

  vi.unstubAllGlobals();
});

// =============================================
// RESIZE OBSERVER
// Required by responsive chart components
// =============================================

class ResizeObserverMock {
  observe() {}

  unobserve() {}

  disconnect() {}
}

globalThis.ResizeObserver = ResizeObserverMock;

// =============================================
// MATCH MEDIA
// Required by responsive UI components
// =============================================

Object.defineProperty(window, "matchMedia", {
  writable: true,

  value: (query) => ({
    matches: false,
    media: query,
    onchange: null,

    addListener() {},

    removeListener() {},

    addEventListener() {},

    removeEventListener() {},

    dispatchEvent() {
      return false;
    },
  }),
});

// =============================================
// SCROLL INTO VIEW
// =============================================

if (!HTMLElement.prototype.scrollIntoView) {
  HTMLElement.prototype.scrollIntoView =
    function () {};
}