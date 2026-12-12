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

import userEvent
  from "@testing-library/user-event";

import Modal
  from "../components/Modal";

describe("Reusable Modal component", () => {
  it("renders modal title", () => {
    render(
      <Modal
        title="Record Payment"
        onClose={vi.fn()}
      >
        <p>Payment Form</p>
      </Modal>
    );

    expect(
      screen.getByText("Record Payment")
    ).toBeInTheDocument();
  });

  it("renders modal children", () => {
    render(
      <Modal
        title="Booking Details"
        onClose={vi.fn()}
      >
        <p>Guest Booking Information</p>
      </Modal>
    );

    expect(
      screen.getByText(
        "Guest Booking Information"
      )
    ).toBeInTheDocument();
  });

  it("supports form input inside modal", async () => {
    const user = userEvent.setup();

    render(
      <Modal
        title="Record Payment"
        onClose={vi.fn()}
      >
        <label htmlFor="payment-amount">
          Payment Amount
        </label>

        <input
          id="payment-amount"
          type="number"
        />
      </Modal>
    );

    const amount = screen.getByRole(
      "spinbutton",
      {
        name: "Payment Amount",
      }
    );

    await user.type(amount, "2000");

    expect(amount).toHaveValue(2000);
  });

  it("supports form submission inside modal", async () => {
    const user = userEvent.setup();

    const onSubmit = vi.fn((event) => {
      event.preventDefault();
    });

    render(
      <Modal
        title="Record Payment"
        onClose={vi.fn()}
      >
        <form onSubmit={onSubmit}>
          <button type="submit">
            Save Payment
          </button>
        </form>
      </Modal>
    );

    await user.click(
      screen.getByRole("button", {
        name: "Save Payment",
      })
    );

    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("calls onClose when close button is clicked", async () => {
    const user = userEvent.setup();

    const onClose = vi.fn();

    render(
      <Modal
        title="Booking Details"
        onClose={onClose}
      >
        <p>Booking Information</p>
      </Modal>
    );

    const buttons =
      screen.getAllByRole("button");

    // With no buttons in the supplied children,
    // the modal should provide its close button.

    expect(buttons).toHaveLength(1);

    await user.click(buttons[0]);

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});