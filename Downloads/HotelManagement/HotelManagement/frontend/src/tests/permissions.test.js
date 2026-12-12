import {
  describe,
  it,
  expect,
} from "vitest";

import {
  ROLES,
  hasPermission,
} from "../utils/permissions";

describe("GrandStay role permissions", () => {
  const allRoles = [
    ROLES.ADMIN,
    ROLES.RECEPTIONIST,
    ROLES.HOUSEKEEPING,
  ];

  // =============================================
  // COMMON PERMISSIONS
  // =============================================

  it.each(allRoles)(
    "%s can access dashboard",
    (role) => {
      expect(
        hasPermission(role, "dashboard")
      ).toBe(true);
    }
  );

  it.each(allRoles)(
    "%s can access rooms",
    (role) => {
      expect(
        hasPermission(role, "rooms")
      ).toBe(true);
    }
  );

  // =============================================
  // ADMINISTRATOR PERMISSIONS
  // =============================================

  it.each([
    "customers",
    "bookings",
    "payments",
    "housekeeping",
    "employees",
    "departments",
    "drivers",
    "reports",
    "manageRooms",
    "manageDrivers",
    "processRefunds",
    "viewFinancialSummary",
    "exportReports",
  ])(
    "administrator can access %s",
    (permission) => {
      expect(
        hasPermission(
          ROLES.ADMIN,
          permission
        )
      ).toBe(true);
    }
  );

  // =============================================
  // RECEPTIONIST PERMISSIONS
  // =============================================

  it.each([
    "customers",
    "bookings",
    "payments",
    "drivers",
    "recordPayments",
    "downloadReceipts",
  ])(
    "receptionist can access %s",
    (permission) => {
      expect(
        hasPermission(
          ROLES.RECEPTIONIST,
          permission
        )
      ).toBe(true);
    }
  );

  it.each([
    "employees",
    "departments",
    "housekeeping",
    "reports",
    "manageRooms",
    "manageDrivers",
    "processRefunds",
    "viewFinancialSummary",
    "exportReports",
  ])(
    "receptionist cannot access %s",
    (permission) => {
      expect(
        hasPermission(
          ROLES.RECEPTIONIST,
          permission
        )
      ).toBe(false);
    }
  );

  // =============================================
  // HOUSEKEEPING PERMISSIONS
  // =============================================

  it.each([
    "housekeeping",
  ])(
    "housekeeping can access %s",
    (permission) => {
      expect(
        hasPermission(
          ROLES.HOUSEKEEPING,
          permission
        )
      ).toBe(true);
    }
  );

  it.each([
    "customers",
    "bookings",
    "payments",
    "employees",
    "departments",
    "drivers",
    "reports",
    "manageRooms",
    "recordPayments",
    "processRefunds",
    "exportReports",
  ])(
    "housekeeping cannot access %s",
    (permission) => {
      expect(
        hasPermission(
          ROLES.HOUSEKEEPING,
          permission
        )
      ).toBe(false);
    }
  );

  // =============================================
  // INVALID PERMISSIONS
  // =============================================

  it("rejects unknown roles", () => {
    expect(
      hasPermission(
        "UnknownRole",
        "dashboard"
      )
    ).toBe(false);
  });

  it("rejects unassigned users", () => {
    expect(
      hasPermission(
        "Unassigned",
        "reports"
      )
    ).toBe(false);
  });

  it("rejects null roles", () => {
    expect(
      hasPermission(
        null,
        "dashboard"
      )
    ).toBe(false);
  });

  it("rejects undefined roles", () => {
    expect(
      hasPermission(
        undefined,
        "dashboard"
      )
    ).toBe(false);
  });

  it("rejects unknown permissions", () => {
    expect(
      hasPermission(
        ROLES.ADMIN,
        "unknownPermission"
      )
    ).toBe(false);
  });
});