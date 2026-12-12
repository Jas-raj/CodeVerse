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
  Routes,
  Route,
} from "react-router-dom";

import RoleRoute
  from "../components/RoleRoute";

import {
  useAuth,
} from "../context/AuthContext";

import {
  hasPermission,
} from "../utils/permissions";

vi.mock("../context/AuthContext", () => ({
  useAuth: vi.fn(),
}));

function renderRoleRoute(
  role,
  permission = "reports"
) {
  useAuth.mockReturnValue({
    user: {
      id: 1,
      username: "test-user",
      role,
    },

    role,

    isAuthenticated: true,

    loading: false,

    can: (requestedPermission) =>
      hasPermission(
        role,
        requestedPermission
      ),
  });

  return render(
    <MemoryRouter
      initialEntries={["/protected"]}
    >
      <Routes>
        <Route
          path="/access-denied"
          element={<h1>Access Denied</h1>}
        />

        <Route
          path="/dashboard"
          element={<h1>Dashboard Page</h1>}
        />

        <Route
          element={
            <RoleRoute
              permission={permission}
            >
              <h1>Protected Module</h1>
            </RoleRoute>
          }
        >
          <Route
            path="/protected"
            element={
              <h1>Protected Module</h1>
            }
          />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

describe("RoleRoute", () => {
  it("allows administrator to access reports", () => {
    renderRoleRoute(
      "Administrator",
      "reports"
    );

    expect(
      screen.getByText("Protected Module")
    ).toBeInTheDocument();
  });

  it("blocks receptionist from reports", () => {
    renderRoleRoute(
      "Receptionist",
      "reports"
    );

    expect(
      screen.queryByText("Protected Module")
    ).not.toBeInTheDocument();
  });

  it("blocks housekeeping from payments", () => {
    renderRoleRoute(
      "Housekeeping",
      "payments"
    );

    expect(
      screen.queryByText("Protected Module")
    ).not.toBeInTheDocument();
  });

  it("allows receptionist to access bookings", () => {
    renderRoleRoute(
      "Receptionist",
      "bookings"
    );

    expect(
      screen.getByText("Protected Module")
    ).toBeInTheDocument();
  });

  it("allows housekeeping to access cleaning tasks", () => {
    renderRoleRoute(
      "Housekeeping",
      "housekeeping"
    );

    expect(
      screen.getByText("Protected Module")
    ).toBeInTheDocument();
  });

  it("blocks unassigned users", () => {
    renderRoleRoute(
      "Unassigned",
      "reports"
    );

    expect(
      screen.queryByText("Protected Module")
    ).not.toBeInTheDocument();
  });
});