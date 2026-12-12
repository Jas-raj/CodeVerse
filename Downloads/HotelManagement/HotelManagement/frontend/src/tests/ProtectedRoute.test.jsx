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

import ProtectedRoute
  from "../components/ProtectedRoute";

import {
  useAuth,
} from "../context/AuthContext";

vi.mock("../context/AuthContext", () => ({
  useAuth: vi.fn(),
}));

function renderProtectedRoute() {
  return render(
    <MemoryRouter
      initialEntries={["/dashboard"]}
    >
      <Routes>
        <Route
          path="/login"
          element={<h1>Login Page</h1>}
        />

        <Route
          element={
            <ProtectedRoute>
              <h1>Protected Dashboard</h1>
            </ProtectedRoute>
          }
        >
          <Route
            path="/dashboard"
            element={
              <h1>Protected Dashboard</h1>
            }
          />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

describe("ProtectedRoute", () => {
  it("allows authenticated users", () => {
    useAuth.mockReturnValue({
      user: {
        id: 1,
        username: "administrator",
      },

      token: "test-token",
      accessToken: "test-token",
      isAuthenticated: true,
      loading: false,
    });

    renderProtectedRoute();

    expect(
      screen.getByText(
        "Protected Dashboard"
      )
    ).toBeInTheDocument();
  });

  it("redirects unauthenticated users", () => {
    useAuth.mockReturnValue({
      user: null,
      token: null,
      accessToken: null,
      isAuthenticated: false,
      loading: false,
    });

    renderProtectedRoute();

    expect(
      screen.getByText("Login Page")
    ).toBeInTheDocument();

    expect(
      screen.queryByText(
        "Protected Dashboard"
      )
    ).not.toBeInTheDocument();
  });

  it("does not display protected content while loading", () => {
    useAuth.mockReturnValue({
      user: null,
      token: null,
      accessToken: null,
      isAuthenticated: false,
      loading: true,
    });

    renderProtectedRoute();

    expect(
      screen.queryByText(
        "Protected Dashboard"
      )
    ).not.toBeInTheDocument();
  });
});