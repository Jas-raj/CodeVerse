
import {
  useState,
  useEffect,
  useRef,
} from "react";

import {
  useLocation,
  useNavigate,
} from "react-router-dom";

import {
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronRight,
  ChevronDown,
  CalendarDays,
  UserRound,
  ShieldCheck,
  LogOut,
  Mail,
} from "lucide-react";

import { useAuth } from "../context/AuthContext";

import "../styles/header.css";

const PAGE_NAMES = {
  dashboard: "Dashboard",
  rooms: "Rooms",
  customers: "Customers",
  bookings: "Bookings",
  payments: "Payments",
  housekeeping: "Housekeeping",
  reports: "Reports",
  audit: "Audit Logs",
  departments: "Departments",
  employees: "Employees",
  drivers: "Drivers",
  "access-denied": "Access Denied",
};

export default function Header({
  collapsed,
  onToggle,
  onMobileMenu,
}) {
  const { user, logout } = useAuth();

  const location = useLocation();
  const navigate = useNavigate();

  const [profileOpen, setProfileOpen] = useState(false);

  const profileRef = useRef(null);
  const profileButtonRef = useRef(null);

  const currentPath =
    location.pathname.split("/").filter(Boolean)[0];

  const pageName =
    PAGE_NAMES[currentPath] || "Dashboard";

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

  const today = new Date().toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  useEffect(() => {

    function handleOutsideClick(event) {
      if (
        profileRef.current &&
        !profileRef.current.contains(event.target)
      ) {
        setProfileOpen(false);
      }
    }

    function handleEscape(event) {
      if (event.key === "Escape" && profileOpen) {
        setProfileOpen(false);
        profileButtonRef.current?.focus();
      }
    }

    document.addEventListener(
      "pointerdown",
      handleOutsideClick
    );

    document.addEventListener(
      "keydown",
      handleEscape
    );

    return () => {
      document.removeEventListener(
        "pointerdown",
        handleOutsideClick
      );

      document.removeEventListener(
        "keydown",
        handleEscape
      );
    };

  }, [profileOpen]);

  useEffect(() => {
    setProfileOpen(false);
  }, [location.pathname]);

  async function handleLogout() {
    try {
      await logout();
      setProfileOpen(false);
      navigate("/login", { replace: true });
    } catch (error) {
      window.alert("Unable to log out. Please try again.");
    }
  }

  return (
    <header className="gs-header">

      {/* Left section */}

      <div className="gs-header-left">

        <button
          type="button"
          className="gs-header-toggle gs-header-desktop-toggle"
          onClick={onToggle}
          aria-label={
            collapsed ? "Expand sidebar" : "Collapse sidebar"
          }
          aria-expanded={!collapsed}
        >
          {collapsed ? (
            <PanelLeftOpen size={21} />
          ) : (
            <PanelLeftClose size={21} />
          )}
        </button>

        <button
          type="button"
          className="gs-header-toggle gs-header-mobile-toggle"
          onClick={onMobileMenu}
          aria-label="Open navigation"
          aria-haspopup="dialog"
        >
          <Menu size={23} />
        </button>

        <div className="gs-header-breadcrumb">
          <span>Workspace</span>

          <ChevronRight size={15} />

          <strong>{pageName}</strong>
        </div>

      </div>

      {/* Right section */}

      <div className="gs-header-right">

        <div className="gs-header-date">
          <CalendarDays size={17} />
          <span>{today}</span>
        </div>

        <div className="gs-header-divider" />

        {/* User profile */}

        <div
          className="gs-header-profile"
          ref={profileRef}
        >

          <button
            ref={profileButtonRef}
            type="button"
            className="gs-header-profile-button"
            onClick={() => setProfileOpen(previous => !previous)}
            aria-label="User profile"
            aria-expanded={profileOpen}
            aria-controls="gs-profile-dropdown"
          >

            <div className="gs-header-avatar">
              {initials}
            </div>

            <div className="gs-header-user-info">
              <strong>{displayName}</strong>
              <span>{role}</span>
            </div>

            <ChevronDown
              size={16}
              className={
                profileOpen ? "gs-header-chevron-open" : ""
              }
            />

          </button>

          {profileOpen && (

            <div
              className="gs-header-dropdown"
              id="gs-profile-dropdown"
            >

              <div className="gs-header-dropdown-top">

                <div className="gs-header-avatar gs-header-avatar-large">
                  {initials}
                </div>

                <strong>{displayName}</strong>

                <span>
                  @{user?.username || "user"}
                </span>

              </div>

              <div className="gs-header-dropdown-details">

                <div>
                  <UserRound size={17} />

                  <span>
                    Account
                    <strong>{user?.username || "—"}</strong>
                  </span>
                </div>

                <div>
                  <ShieldCheck size={17} />

                  <span>
                    Role
                    <strong>{role}</strong>
                  </span>
                </div>

                {user?.email && (
                  <div>
                    <Mail size={17} />

                    <span>
                      Email
                      <strong>{user.email}</strong>
                    </span>
                  </div>
                )}

              </div>

              <div className="gs-header-dropdown-footer">

                <button
                  type="button"
                  onClick={handleLogout}
                >
                  <LogOut size={18} />
                  Sign out
                </button>

              </div>

            </div>

          )}

        </div>

      </div>

    </header>
  );
}
