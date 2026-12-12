import React from "react";

import {
  describe,
  it,
  expect,
  vi,
} from "vitest";

import {
  render,
  screen,
} from "@testing-library/react";

import {
  MemoryRouter,
} from "react-router-dom";

import Sidebar
  from "../components/Sidebar";

import {
  useAuth,
} from "../context/AuthContext";

import {
  hasPermission,
} from "../utils/permissions";

vi.mock("../context/AuthContext", () => ({
  useAuth: vi.fn(),
}));

function renderSidebar(role) {
  useAuth.mockReturnValue({
    user: {
      id: 1,
      username: "test-user",
      first_name: "Test",
      last_name: "User",
      role,
    },

    role,

    loading: false,

    isAuthenticated: true,

    logout: vi.fn(),

    can: (permission) =>
      hasPermission(role, permission),
  });

  return render(
    <MemoryRouter>
      <Sidebar />
    </MemoryRouter>
  );
}

function getLink(path) {
  return screen
    .queryAllByRole("link")
    .find(
      (link) =>
        link.getAttribute("href") === path
    );
}

describe("Administrator sidebar", () => {
  it.each([
    "/dashboard",
    "/rooms",
    "/customers",
    "/bookings",
    "/payments",
    "/housekeeping",
    "/employees",
    "/departments",
    "/drivers",
    "/reports",
  ])(
    "displays %s navigation",
    (path) => {
      renderSidebar("Administrator");

      expect(
        getLink(path)
      ).toBeInTheDocument();
    }
  );
});

describe("Receptionist sidebar", () => {
  it.each([
    "/dashboard",
    "/rooms",
    "/customers",
    "/bookings",
    "/payments",
    "/drivers",
  ])(
    "displays %s navigation",
    (path) => {
      renderSidebar("Receptionist");

      expect(
        getLink(path)
      ).toBeInTheDocument();
    }
  );

  it.each([
    "/employees",
    "/departments",
    "/housekeeping",
    "/reports",
  ])(
    "hides %s navigation",
    (path) => {
      renderSidebar("Receptionist");

      expect(
        getLink(path)
      ).toBeUndefined();
    }
  );
});

describe("Housekeeping sidebar", () => {
  it.each([
    "/dashboard",
    "/rooms",
    "/housekeeping",
  ])(
    "displays %s navigation",
    (path) => {
      renderSidebar("Housekeeping");

      expect(
        getLink(path)
      ).toBeInTheDocument();
    }
  );

  it.each([
    "/customers",
    "/bookings",
    "/payments",
    "/employees",
    "/departments",
    "/drivers",
    "/reports",
  ])(
    "hides %s navigation",
    (path) => {
      renderSidebar("Housekeeping");

      expect(
        getLink(path)
      ).toBeUndefined();
    }
  );
});