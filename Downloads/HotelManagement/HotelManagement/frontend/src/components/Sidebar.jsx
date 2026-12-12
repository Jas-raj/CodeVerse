
import { NavLink, useNavigate } from "react-router-dom";

import {
  Hotel,
  LayoutDashboard,
  BedDouble,
  Users,
  CalendarDays,
  Wallet,
  ClipboardCheck,
  ChartColumn,
  ShieldCheck,
  Building2,
  Contact,
  CarFront,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from "lucide-react";

import { useAuth } from "../context/AuthContext";

import "../styles/sidebar.css";

const navigationGroups = [
  {
    title: "WORKSPACE",
    items: [
      {
        label: "Dashboard",
        path: "/dashboard",
        icon: LayoutDashboard,
        permission: "dashboard",
      },
    ],
  },
  {
    title: "HOTEL OPERATIONS",
    items: [
      {
        label: "Rooms",
        path: "/rooms",
        icon: BedDouble,
        permission: "rooms",
      },
      {
        label: "Customers",
        path: "/customers",
        icon: Users,
        permission: "customers",
      },
      {
        label: "Bookings",
        path: "/bookings",
        icon: CalendarDays,
        permission: "bookings",
      },
      {
        label: "Payments",
        path: "/payments",
        icon: Wallet,
        permission: "payments",
      },
      {
        label: "Housekeeping",
        path: "/housekeeping",
        icon: ClipboardCheck,
        permission: "housekeeping",
      },
    ],
  },
  {
    title: "ADMINISTRATION",
    items: [
      {
        label: "Reports",
        path: "/reports",
        icon: ChartColumn,
        permission: "reports",
      },
      {
        label: "Audit Logs",
        path: "/audit",
        icon: ShieldCheck,
        permission: "audit",
      },
      {
        label: "Departments",
        path: "/departments",
        icon: Building2,
        permission: "departments",
      },
      {
        label: "Employees",
        path: "/employees",
        icon: Contact,
        permission: "employees",
      },
      {
        label: "Drivers",
        path: "/drivers",
        icon: CarFront,
        permission: "drivers",
      },
    ],
  },
];

export default function Sidebar({
  collapsed = false,
  onToggle,
  onNavigate,
  mobile = false,
}) {
  const { user, can, logout } = useAuth();

  const navigate = useNavigate();

  const displayName =
    [user?.first_name, user?.last_name]
      .filter(Boolean)
      .join(" ") ||
    user?.username ||
    "Team Member";

  const role = user?.role || "Staff";

  const initials = displayName
    .split(/\s+/)
    .slice(0, 2)
    .map(name => name.charAt(0).toUpperCase())
    .join("");

  async function handleLogout() {
    try {
      await logout();
      onNavigate?.();
      navigate("/login", { replace: true });
    } catch (error) {
      window.alert("Unable to log out. Please try again.");
    }
  }

  return (
    <div
      className={`gs-sidebar ${
        collapsed && !mobile ? "gs-sidebar-collapsed" : ""
      }`}
    >

      {/* Brand */}

      <div className="gs-sidebar-brand">

        <NavLink
          to="/dashboard"
          className="gs-sidebar-logo"
          onClick={onNavigate}
          aria-label="GrandStay Dashboard"
        >
          <div className="gs-sidebar-logo-icon">
            <Hotel size={28} strokeWidth={1.7} />
          </div>

          {(!collapsed || mobile) && (
            <div className="gs-sidebar-brand-text">
              <strong>GrandStay</strong>
              <span>HOTEL MANAGEMENT</span>
            </div>
          )}
        </NavLink>

        {mobile && (
          <button
            type="button"
            className="gs-sidebar-toggle"
            onClick={onNavigate}
            aria-label="Close navigation"
          >
            <X size={21} />
          </button>
        )}

      </div>

      {/* Navigation */}

      <nav
        className="gs-sidebar-navigation"
        aria-label="Main navigation"
      >

        {navigationGroups.map(group => {

          const visibleItems = group.items.filter(
            item => can?.(item.permission)
          );

          if (visibleItems.length === 0) {
            return null;
          }

          return (
            <section
              className="gs-sidebar-group"
              key={group.title}
            >

              {(!collapsed || mobile) && (
                <h3 className="gs-sidebar-group-title">
                  {group.title}
                </h3>
              )}

              {visibleItems.map(item => {

                const Icon = item.icon;

                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    onClick={onNavigate}
                    aria-label={item.label}
                    title={collapsed ? item.label : undefined}
                    className={({ isActive }) =>
                      `gs-sidebar-link ${
                        isActive ? "gs-sidebar-link-active" : ""
                      }`
                    }
                  >
                    <Icon size={20} strokeWidth={1.8} />

                    {(!collapsed || mobile) && (
                      <span>{item.label}</span>
                    )}
                  </NavLink>
                );

              })}

            </section>
          );

        })}

      </nav>

      {/* User information */}

      <div className="gs-sidebar-bottom">

        <div className="gs-sidebar-user">

          <div className="gs-sidebar-avatar">
            {initials}
          </div>

          {(!collapsed || mobile) && (
            <div className="gs-sidebar-user-info">
              <strong>{displayName}</strong>
              <span>{role}</span>
            </div>
          )}

        </div>

        <button
          type="button"
          className="gs-sidebar-logout"
          onClick={handleLogout}
          aria-label="Logout"
          title="Logout"
        >
          <LogOut size={19} />

          {(!collapsed || mobile) && (
            <span>Logout</span>
          )}
        </button>

        {!mobile && (
          <button
            type="button"
            className="gs-sidebar-collapse-button"
            onClick={onToggle}
            aria-label={
              collapsed ? "Expand sidebar" : "Collapse sidebar"
            }
            title={
              collapsed ? "Expand sidebar" : "Collapse sidebar"
            }
          >
            {collapsed ? (
              <PanelLeftOpen size={19} />
            ) : (
              <PanelLeftClose size={19} />
            )}

            {!collapsed && <span>Collapse sidebar</span>}
          </button>
        )}

      </div>

    </div>
  );
}
