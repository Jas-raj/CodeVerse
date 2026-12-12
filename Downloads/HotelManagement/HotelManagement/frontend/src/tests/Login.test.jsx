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

import userEvent
  from "@testing-library/user-event";

import {
  MemoryRouter,
  Routes,
  Route,
} from "react-router-dom";

import Login from "../pages/Login";

import {
  useAuth,
} from "../context/AuthContext";

vi.mock("../context/AuthContext", () => ({
  useAuth: vi.fn(),
}));

const mockLogin = vi.fn();

function renderLogin() {
  return render(
    <MemoryRouter initialEntries={["/login"]}>
      <Routes>
        <Route
          path="/login"
          element={<Login />}
        />

        <Route
          path="/dashboard"
          element={<h1>Dashboard Page</h1>}
        />
      </Routes>
    </MemoryRouter>
  );
}

function getUsernameInput(container) {
  return (
    screen.queryByLabelText(/username/i) ||
    screen.queryByPlaceholderText(/username/i) ||
    container.querySelector(
      'input[name="username"], input[type="text"]'
    )
  );
}

function getPasswordInput(container) {
  return (
    screen.queryByLabelText(/^password$/i) ||
    screen.queryByPlaceholderText(/password/i) ||
    container.querySelector(
      'input[type="password"]'
    )
  );
}

function getSubmitButton(container) {
  return (
    container.querySelector(
      'button[type="submit"]'
    ) ||
    screen.getByRole("button", {
      name: /login|log in|sign in/i,
    })
  );
}

describe("Login page", () => {
  beforeEach(() => {
    mockLogin.mockReset();

    useAuth.mockReturnValue({
      user: null,
      role: null,
      loading: false,
      isAuthenticated: false,
      login: mockLogin,
    });
  });

  it("renders username input", () => {
    const { container } = renderLogin();

    expect(
      getUsernameInput(container)
    ).toBeInTheDocument();
  });

  it("renders password input", () => {
    const { container } = renderLogin();

    expect(
      getPasswordInput(container)
    ).toBeInTheDocument();
  });

  it("renders login button", () => {
    const { container } = renderLogin();

    expect(
      getSubmitButton(container)
    ).toBeInTheDocument();
  });

  it("masks password input", () => {
    const { container } = renderLogin();

    expect(
      getPasswordInput(container)
    ).toHaveAttribute("type", "password");
  });

  it("accepts username and password", async () => {
    const user = userEvent.setup();

    const { container } = renderLogin();

    const username =
      getUsernameInput(container);

    const password =
      getPasswordInput(container);

    await user.type(username, "testadmin");

    await user.type(password, "TestPassword123");

    expect(username).toHaveValue("testadmin");

    expect(password).toHaveValue(
      "TestPassword123"
    );
  });

  it("submits login credentials", async () => {
    const user = userEvent.setup();

    mockLogin.mockResolvedValue({
      success: true,
    });

    const { container } = renderLogin();

    await user.type(
      getUsernameInput(container),
      "testadmin"
    );

    await user.type(
      getPasswordInput(container),
      "TestPassword123"
    );

    await user.click(
      getSubmitButton(container)
    );

    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledTimes(1);
    });

    // Supports positional or object credentials.

    const credentials = mockLogin.mock.calls[0];

    if (typeof credentials[0] === "object") {
      expect(credentials[0]).toMatchObject({
        username: "testadmin",
        password: "TestPassword123",
      });
    } else {
      expect(credentials).toEqual([
        "testadmin",
        "TestPassword123",
      ]);
    }
  });

  it("does not submit empty credentials", async () => {
    const user = userEvent.setup();

    const { container } = renderLogin();

    await user.click(
      getSubmitButton(container)
    );

    expect(mockLogin).not.toHaveBeenCalled();
  });

  it("does not submit when password is missing", async () => {
    const user = userEvent.setup();

    const { container } = renderLogin();

    await user.type(
      getUsernameInput(container),
      "testadmin"
    );

    await user.click(
      getSubmitButton(container)
    );

    expect(mockLogin).not.toHaveBeenCalled();
  });
});