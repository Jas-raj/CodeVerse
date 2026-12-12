// ======================================================
// APPLICATION ROLES
// ======================================================

export const ROLES = {
  ADMIN: "Administrator",
  RECEPTIONIST: "Receptionist",
  HOUSEKEEPING: "Housekeeping",
};


// ======================================================
// ROLE GROUPS
// ======================================================

const ADMIN_ONLY = [
  ROLES.ADMIN,
];

const ADMIN_RECEPTIONIST = [
  ROLES.ADMIN,
  ROLES.RECEPTIONIST,
];

const ADMIN_HOUSEKEEPING = [
  ROLES.ADMIN,
  ROLES.HOUSEKEEPING,
];

const ALL_ROLES = [
  ROLES.ADMIN,
  ROLES.RECEPTIONIST,
  ROLES.HOUSEKEEPING,
];


// ======================================================
// APPLICATION PERMISSIONS
// ======================================================

export const PERMISSIONS = {

  // Dashboard

  dashboard: ALL_ROLES,

  // Rooms

  rooms: ALL_ROLES,

  manageRooms: ADMIN_ONLY,

  updateCleaning: ADMIN_HOUSEKEEPING,

  // Customers

  customers: ADMIN_RECEPTIONIST,

  manageCustomers: ADMIN_RECEPTIONIST,

  // Bookings

  bookings: ADMIN_RECEPTIONIST,

  manageBookings: ADMIN_RECEPTIONIST,

  createBookings: ADMIN_RECEPTIONIST,

  rescheduleBookings: ADMIN_RECEPTIONIST,

  cancelBookings: ADMIN_RECEPTIONIST,

  checkInGuests: ADMIN_RECEPTIONIST,

  checkOutGuests: ADMIN_RECEPTIONIST,

  downloadInvoices: ADMIN_RECEPTIONIST,

  // Payments

  payments: ADMIN_RECEPTIONIST,

  recordPayments: ADMIN_RECEPTIONIST,

  downloadReceipts: ADMIN_RECEPTIONIST,

  processRefunds: ADMIN_ONLY,

  viewFinancialSummary: ADMIN_ONLY,

  // Employees

  employees: ADMIN_ONLY,

  manageEmployees: ADMIN_ONLY,

  // Departments

  departments: ADMIN_ONLY,

  manageDepartments: ADMIN_ONLY,

  // Drivers

  drivers: ADMIN_RECEPTIONIST,

  manageDrivers: ADMIN_ONLY,

  // Housekeeping

  housekeeping: ADMIN_HOUSEKEEPING,

  viewHousekeeping: ADMIN_HOUSEKEEPING,

  manageHousekeeping: ADMIN_ONLY,

  createHousekeepingTasks: ADMIN_ONLY,

  assignHousekeepingTasks: ADMIN_ONLY,

  startCleaning: ADMIN_HOUSEKEEPING,

  completeCleaning: ADMIN_HOUSEKEEPING,

  inspectRooms: ADMIN_ONLY,

  updateTaskPriority: ADMIN_ONLY,

  cancelHousekeepingTasks: ADMIN_ONLY,

  addHousekeepingNotes: ADMIN_HOUSEKEEPING,

  // Reports and Analytics

  reports: ADMIN_ONLY,

  viewReports: ADMIN_ONLY,

  viewRevenueReports: ADMIN_ONLY,

  viewOccupancyReports: ADMIN_ONLY,

  exportReports: ADMIN_ONLY,

  // Audit Log Management

  audit: ADMIN_ONLY,

  auditLogs: ADMIN_ONLY,

  viewAuditLogs: ADMIN_ONLY,

  viewAuditDetails: ADMIN_ONLY,

  viewSecurityEvents: ADMIN_ONLY,

  viewFinancialEvents: ADMIN_ONLY,

};


// ======================================================
// PERMISSION CHECK
// ======================================================

export function hasPermission(role, permission) {
  if (!role || !permission) {
    return false;
  }

  const allowedRoles = PERMISSIONS[permission];

  if (!allowedRoles) {
    return false;
  }

  return allowedRoles.includes(role);
}