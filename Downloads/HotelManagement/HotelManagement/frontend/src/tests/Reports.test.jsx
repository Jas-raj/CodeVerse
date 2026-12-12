import React from "react";

import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
} from "vitest";

import {
  render,
  screen,
  waitFor,
} from "@testing-library/react";

import {
  MemoryRouter,
} from "react-router-dom";

import Reports
  from "../pages/Reports";

import api
  from "../api/axios";

import {
  useAuth,
} from "../context/AuthContext";

vi.mock("../api/axios", () => ({
  default: {
    get: vi.fn(),
  },
}));

vi.mock("../context/AuthContext", () => ({
  useAuth: vi.fn(),
}));

function renderReports() {
  return render(
    <MemoryRouter>
      <Reports />
    </MemoryRouter>
  );
}

describe("Reports API integration", () => {
  beforeEach(() => {
    api.get.mockReset();

    useAuth.mockReturnValue({
      user: {
        id: 1,
        username: "administrator",
        role: "Administrator",
      },

      role: "Administrator",

      loading: false,

      can: () => true,
    });
  });

  it("requests dashboard report data", async () => {
    api.get.mockRejectedValue(
      new Error("Test network error")
    );

    renderReports();

    await waitFor(() => {
      expect(
        api.get.mock.calls.some(
          ([url]) =>
            String(url).includes(
              "reports/dashboard/"
            )
        )
      ).toBe(true);
    });
  });

  it("sends report date parameters", async () => {
    api.get.mockRejectedValue(
      new Error("Test network error")
    );

    renderReports();

    await waitFor(() => {
      const dashboardCall =
        api.get.mock.calls.find(
          ([url]) =>
            String(url).includes(
              "reports/dashboard/"
            )
        );

      expect(dashboardCall).toBeDefined();

      const [url, config] = dashboardCall;

      const query = new URLSearchParams(
        String(url).split("?")[1] || ""
      );

      const startDate =
        config?.params?.start_date ||
        query.get("start_date");

      const endDate =
        config?.params?.end_date ||
        query.get("end_date");

      expect(startDate).toMatch(
        /^\d{4}-\d{2}-\d{2}$/
      );

      expect(endDate).toMatch(
        /^\d{4}-\d{2}-\d{2}$/
      );

      expect(startDate <= endDate).toBe(true);
    });
  });

  it("displays an error when report request fails", async () => {
    api.get.mockRejectedValue({
      message: "Network error",

      response: {
        status: 500,

        data: {
          detail: "Unable to load reports",
        },
      },
    });

    renderReports();

    await waitFor(() => {
      const errorMessages =
        screen.queryAllByText(
          /unable to load|failed to load|could not load|network error|something went wrong|error loading/i
        );

      const alerts =
        screen.queryAllByRole("alert");

      expect(
        errorMessages.length > 0 ||
        alerts.some(
          (alert) =>
            /error|failed|unable|could not/i.test(
              alert.textContent
            )
        )
      ).toBe(true);
    });
  });
});