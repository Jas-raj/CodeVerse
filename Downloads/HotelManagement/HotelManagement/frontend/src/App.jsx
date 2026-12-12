import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  Link,
} from "react-router-dom";

import { ShieldAlert } from "lucide-react";


// ======================================================
// AUTHENTICATION
// ======================================================

import { AuthProvider } from "./context/AuthContext";

import ProtectedRoute from "./components/ProtectedRoute";

import RoleRoute from "./components/RoleRoute";


// ======================================================
// LAYOUT
// ======================================================

import DashboardLayout from "./layouts/DashboardLayout";


// ======================================================
// APPLICATION PAGES
// ======================================================

import Login from "./pages/Login";

import Dashboard from "./pages/Dashboard";

import Rooms from "./pages/Rooms";

import Customers from "./pages/Customers";

import Bookings from "./pages/Bookings";

import Payments from "./pages/Payments";

import Housekeeping from "./pages/Housekeeping";

import Reports from "./pages/Reports";

import AuditLogs from "./pages/AuditLogs";

import Departments from "./pages/Departments";

import Employees from "./pages/Employees";

import Drivers from "./pages/Drivers";


// ======================================================
// ACCESS DENIED PAGE
// ======================================================

function AccessDenied() {
  return (
    <div
      style={{
        minHeight: "65vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
        padding: "30px",
      }}
    >
      <div
        style={{
          width: "85px",
          height: "85px",
          borderRadius: "50%",
          background: "#fee2e2",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          marginBottom: "20px",
        }}
      >
        <ShieldAlert
          size={42}
          color="#dc2626"
        />
      </div>

      <h1
        style={{
          color: "#18334c",
          margin: "0 0 12px",
        }}
      >
        Access Denied
      </h1>

      <p
        style={{
          color: "#64748b",
          maxWidth: "420px",
          lineHeight: 1.7,
        }}
      >
        You do not have the required permissions
        to access this page. Please contact your
        administrator if you require access.
      </p>

      <Link
        to="/dashboard"
        style={{
          marginTop: "15px",
          background: "#18334c",
          color: "white",
          padding: "12px 22px",
          borderRadius: "8px",
          textDecoration: "none",
          fontSize: "14px",
          fontWeight: 600,
        }}
      >
        Back to Dashboard
      </Link>
    </div>
  );
}


// ======================================================
// APPLICATION ROUTES
// ======================================================

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>

          {/* PUBLIC ROUTE */}

          <Route
            path="/login"
            element={<Login />}
          />


          {/* AUTHENTICATED ROUTES */}

          <Route element={<ProtectedRoute />}>
            <Route element={<DashboardLayout />}>

              <Route
                index
                element={
                  <Navigate
                    to="/dashboard"
                    replace
                  />
                }
              />


              {/* DASHBOARD */}

              <Route
                path="/dashboard"
                element={
                  <RoleRoute permission="dashboard">
                    <Dashboard />
                  </RoleRoute>
                }
              />


              {/* ROOMS */}

              <Route
                path="/rooms"
                element={
                  <RoleRoute permission="rooms">
                    <Rooms />
                  </RoleRoute>
                }
              />


              {/* CUSTOMERS */}

              <Route
                path="/customers"
                element={
                  <RoleRoute permission="customers">
                    <Customers />
                  </RoleRoute>
                }
              />


              {/* BOOKINGS */}

              <Route
                path="/bookings"
                element={
                  <RoleRoute permission="bookings">
                    <Bookings />
                  </RoleRoute>
                }
              />


              {/* PAYMENTS */}

              <Route
                path="/payments"
                element={
                  <RoleRoute permission="payments">
                    <Payments />
                  </RoleRoute>
                }
              />


              {/* HOUSEKEEPING */}

              <Route
                path="/housekeeping"
                element={
                  <RoleRoute permission="housekeeping">
                    <Housekeeping />
                  </RoleRoute>
                }
              />


              {/* REPORTS */}

              <Route
                path="/reports"
                element={
                  <RoleRoute permission="reports">
                    <Reports />
                  </RoleRoute>
                }
              />


              {/* AUDIT LOGS */}

              <Route
                path="/audit"
                element={
                  <RoleRoute permission="audit">
                    <AuditLogs />
                  </RoleRoute>
                }
              />


              {/* DEPARTMENTS */}

              <Route
                path="/departments"
                element={
                  <RoleRoute permission="departments">
                    <Departments />
                  </RoleRoute>
                }
              />


              {/* EMPLOYEES */}

              <Route
                path="/employees"
                element={
                  <RoleRoute permission="employees">
                    <Employees />
                  </RoleRoute>
                }
              />


              {/* DRIVERS */}

              <Route
                path="/drivers"
                element={
                  <RoleRoute permission="drivers">
                    <Drivers />
                  </RoleRoute>
                }
              />


              {/* ACCESS DENIED */}

              <Route
                path="/access-denied"
                element={<AccessDenied />}
              />

            </Route>
          </Route>


          {/* FALLBACK */}

          <Route
            path="*"
            element={
              <Navigate
                to="/dashboard"
                replace
              />
            }
          />

        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}