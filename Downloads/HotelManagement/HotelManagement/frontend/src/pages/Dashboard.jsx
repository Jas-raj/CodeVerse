
import {
  useState,
  useEffect,
  useCallback,
  useRef,
} from "react";

import { Link } from "react-router-dom";

import {
  BedDouble,
  DoorOpen,
  Users,
  Wrench,
  CalendarDays,
  CalendarPlus,
  CalendarCheck,
  CalendarClock,
  Wallet,
  Sparkles,
  CarFront,
  UserRound,
  RefreshCw,
  ArrowUpRight,
  CircleAlert,
  Clock3,
  ChartColumn,
  ShieldCheck,
} from "lucide-react";

import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip,
} from "recharts";

import api from "../api/axios";
import { useAuth } from "../context/AuthContext";
import StatCard from "../components/StatCard";

import "../styles/theme.css";
import "../styles/dashboard.css";


const numberFormatter = new Intl.NumberFormat("en-IN");

const currencyFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});


function formatNumber(value) {
  if (value === undefined || value === null) {
    return "—";
  }

  const number = Number(value);

  return Number.isFinite(number)
    ? numberFormatter.format(number)
    : "—";
}


function formatCurrency(value) {
  if (value === undefined || value === null) {
    return "—";
  }

  const number = Number(value);

  return Number.isFinite(number)
    ? currencyFormatter.format(number)
    : "—";
}


function getGreeting() {
  const hour = new Date().getHours();

  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";

  return "Good evening";
}


export default function Dashboard() {

  const { user, can } = useAuth();

  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState(null);

  const requestRef = useRef(null);


  // =========================================
  // FETCH DASHBOARD DATA
  // =========================================

  const fetchDashboard = useCallback(async () => {

    if (requestRef.current) return;

    const controller = new AbortController();

    requestRef.current = controller;

    setRefreshing(true);
    setError("");

    try {

      const response = await api.get("dashboard/", {
        signal: controller.signal,
      });

      if (!controller.signal.aborted) {
        setStats(response.data);
        setLastUpdated(new Date());
      }

    } catch (err) {

      if (
        controller.signal.aborted ||
        err.code === "ERR_CANCELED"
      ) {
        return;
      }

      const detail = err.response?.data?.detail;

      setError(
        typeof detail === "string"
          ? detail
          : "Unable to load dashboard data."
      );

    } finally {

      if (requestRef.current === controller) {
        requestRef.current = null;
      }

      if (!controller.signal.aborted) {
        setLoading(false);
        setRefreshing(false);
      }

    }

  }, []);


  useEffect(() => {

    fetchDashboard();

    const interval = window.setInterval(() => {

      if (document.visibilityState === "visible") {
        fetchDashboard();
      }

    }, 60000);

    return () => {

      window.clearInterval(interval);

      requestRef.current?.abort();
      requestRef.current = null;

    };

  }, [fetchDashboard]);


  // =========================================
  // USER INFORMATION
  // =========================================

  const displayName =
    user?.first_name ||
    user?.username ||
    "Team Member";

  const role =
    user?.role ||
    stats?.role ||
    "Staff";

  const today = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });


  // =========================================
  // DASHBOARD STATISTICS
  // =========================================

  const totalRooms = Number(stats?.total_rooms ?? 0);
  const occupiedRooms = Number(stats?.occupied_rooms ?? 0);
  const availableRooms = Number(stats?.available_rooms ?? 0);
  const maintenanceRooms = Number(stats?.maintenance_rooms ?? 0);

  const occupancyRate = Math.min(
    100,
    Math.max(
      0,
      Number(
        stats?.occupancy_rate ??
        (
          totalRooms > 0
            ? (occupiedRooms / totalRooms) * 100
            : 0
        )
      ) || 0
    )
  );


  const primaryCards = [
    {
      title: "Total Rooms",
      value: formatNumber(stats?.total_rooms),
      icon: BedDouble,
      color: "blue",
      description: "Total room inventory",
    },
    {
      title: "Available Rooms",
      value: formatNumber(stats?.available_rooms),
      icon: DoorOpen,
      color: "green",
      description: "Availability status",
    },
    {
      title: "Occupied Rooms",
      value: formatNumber(stats?.occupied_rooms),
      icon: Users,
      color: "gold",
      description: "Currently occupied",
    },
    {
      title: "Maintenance",
      value: formatNumber(stats?.maintenance_rooms),
      icon: Wrench,
      color: "red",
      description: "Rooms under maintenance",
    },
  ];


  // Restricted fields are displayed only when
  // the backend includes them in its response.

  const secondaryCards = [
    {
      key: "total_customers",
      title: "Total Customers",
      icon: Users,
      color: "purple",
      description: "Registered hotel guests",
    },
    {
      key: "active_bookings",
      title: "Active Bookings",
      icon: CalendarDays,
      color: "blue",
      description: "Current active reservations",
    },
    {
      key: "reserved_bookings",
      title: "Reserved Bookings",
      icon: CalendarCheck,
      color: "gold",
      description: "Upcoming guest arrivals",
    },
    {
      key: "total_bookings",
      title: "Total Bookings",
      icon: CalendarPlus,
      color: "purple",
      description: "All booking records",
    },
    {
      key: "clean_rooms",
      title: "Clean Rooms",
      icon: Sparkles,
      color: "green",
      description: "Rooms marked clean",
    },
    {
      key: "dirty_rooms",
      title: "Dirty Rooms",
      icon: BedDouble,
      color: "red",
      description: "Rooms requiring cleaning",
    },
    {
      key: "total_employees",
      title: "Total Employees",
      icon: UserRound,
      color: "purple",
      description: "Registered hotel employees",
    },
    {
      key: "available_drivers",
      title: "Available Drivers",
      icon: CarFront,
      color: "green",
      description: "Available transportation staff",
    },
    {
      key: "completed_booking_value",
      title: "Completed Booking Value",
      icon: Wallet,
      color: "gold",
      description: "Value of completed bookings",
      currency: true,
    },
  ].filter(
    (item) => stats?.[item.key] !== undefined
  );


  // =========================================
  // CHART DATA
  // =========================================

  const occupancyData = [
    {
      name: "Occupied",
      value: occupiedRooms,
      color: "#c9a66b",
    },
    {
      name: "Available",
      value: availableRooms,
      color: "#059669",
    },
    {
      name: "Maintenance",
      value: maintenanceRooms,
      color: "#ef4444",
    },
  ];


  const operations = [
    {
      key: "active_bookings",
      label: "Active bookings",
      icon: CalendarDays,
      color: "blue",
    },
    {
      key: "reserved_bookings",
      label: "Reserved bookings",
      icon: CalendarCheck,
      color: "gold",
    },
    {
      key: "clean_rooms",
      label: "Clean rooms",
      icon: Sparkles,
      color: "green",
    },
    {
      key: "dirty_rooms",
      label: "Dirty rooms",
      icon: BedDouble,
      color: "red",
    },
    {
      key: "available_drivers",
      label: "Available drivers",
      icon: CarFront,
      color: "purple",
    },
    {
      key: "overdue_bookings",
      label: "Overdue bookings",
      icon: CalendarClock,
      color: "red",
    },
  ].filter(
    (item) => stats?.[item.key] !== undefined
  );


  // =========================================
  // ROLE-BASED QUICK ACTIONS
  // =========================================

  const quickActions = [
    {
      title: "Manage Rooms",
      description: "Room inventory and availability",
      path: "/rooms",
      permission: "rooms",
      icon: BedDouble,
    },
    {
      title: "Manage Bookings",
      description: "Reservations and guest stays",
      path: "/bookings",
      permission: "bookings",
      icon: CalendarPlus,
    },
    {
      title: "Manage Customers",
      description: "Guest information and records",
      path: "/customers",
      permission: "customers",
      icon: Users,
    },
    {
      title: "Manage Payments",
      description: "Transactions and receipts",
      path: "/payments",
      permission: "payments",
      icon: Wallet,
    },
    {
      title: "Housekeeping",
      description: "Cleaning tasks and inspections",
      path: "/housekeeping",
      permission: "housekeeping",
      icon: Sparkles,
    },
    {
      title: "View Reports",
      description: "Revenue and occupancy analytics",
      path: "/reports",
      permission: "reports",
      icon: ChartColumn,
    },
    {
      title: "Audit Logs",
      description: "Security and activity records",
      path: "/audit",
      permission: "audit",
      icon: ShieldCheck,
    },
  ].filter(
    (action) =>
      typeof can === "function" &&
      can(action.permission)
  );


  return (

    <main className="gs-dashboard gs-fade-in">

      {/* =====================================
          PAGE HEADER
          ===================================== */}

      <header className="gs-dashboard-header">

        <div>
          <h1>Dashboard</h1>

          <p>
            Your hotel operations at a glance.
          </p>
        </div>

        <div className="gs-dashboard-header-actions">

          <span className="gs-dashboard-date">
            <CalendarDays size={16} />
            {today}
          </span>

          <button
            type="button"
            className="gs-dashboard-refresh"
            onClick={fetchDashboard}
            disabled={refreshing}
            aria-label="Refresh dashboard"
          >
            <RefreshCw
              size={17}
              className={
                refreshing ? "gs-dashboard-spin" : ""
              }
            />

            {refreshing ? "Refreshing..." : "Refresh"}

          </button>

        </div>

      </header>


      {/* =====================================
          PREMIUM WELCOME BANNER
          ===================================== */}

      <section className="gs-dashboard-banner">

        <div className="gs-dashboard-banner-content">

          <span className="gs-dashboard-banner-tag">
            <Sparkles size={14} />
            EXCELLENCE IN HOSPITALITY
          </span>

          <h2>
            {getGreeting()}, {displayName}.
          </h2>

          <p>
            Exceptional hospitality begins with
            seamless management. Welcome to your
            GrandStay workspace.
          </p>

          <span className="gs-dashboard-role">
            <ShieldCheck size={15} />
            {role}
          </span>

        </div>

        <div className="gs-dashboard-banner-brand">
          GRANDSTAY
        </div>

      </section>


      {/* =====================================
          ERROR STATE
          ===================================== */}

      {error && (
        <div className="gs-dashboard-error" role="alert">

          <CircleAlert size={20} />

          <div>
            <strong>{error}</strong>

            {stats && (
              <p>Showing the last successfully loaded data.</p>
            )}
          </div>

          <button
            type="button"
            onClick={fetchDashboard}
            disabled={refreshing}
          >
            Retry
          </button>

        </div>
      )}


      {/* =====================================
          LOADING STATE
          ===================================== */}

      {loading ? (

        <div
          className="gs-dashboard-stat-grid"
          role="status"
          aria-label="Loading dashboard statistics"
        >
          {[1, 2, 3, 4].map((item) => (
            <div
              key={item}
              className="gs-dashboard-skeleton"
            />
          ))}
        </div>

      ) : stats && (

        <>

          {/* PRIMARY STATISTICS */}

          <div className="gs-dashboard-section-heading">
            <h2>Room Overview</h2>
            <span>Current inventory</span>
          </div>

          <section className="gs-dashboard-stat-grid">

            {primaryCards.map((card, index) => (
              <StatCard
                key={card.title}
                {...card}
                delay={index * 0.06}
              />
            ))}

          </section>


          {/* OVERDUE BOOKING ALERT */}

          {Number(stats.overdue_bookings) > 0 && (
            <div className="gs-dashboard-overdue">

              <div className="gs-dashboard-overdue-icon">
                <CalendarClock size={25} />
              </div>

              <div>
                <h3>
                  {stats.overdue_bookings} overdue booking(s)
                </h3>

                <p>
                  Some guests have exceeded their
                  scheduled checkout time.
                </p>
              </div>

              {can?.("bookings") && (
                <Link to="/bookings?status=Overdue">
                  View bookings
                  <ArrowUpRight size={16} />
                </Link>
              )}

            </div>
          )}


          {/* CHARTS AND OPERATIONS */}

          <section className="gs-dashboard-overview-grid">

            <article className="gs-dashboard-panel">

              <div className="gs-dashboard-panel-heading">

                <div>
                  <h3>Room Occupancy</h3>
                  <p>Current room distribution</p>
                </div>

                <BedDouble size={21} />

              </div>

              {totalRooms > 0 ? (

                <div className="gs-dashboard-chart-layout">

                  <div className="gs-dashboard-chart">

                    <ResponsiveContainer
                      width="100%"
                      height={240}
                    >
                      <PieChart>

                        <Pie
                          data={occupancyData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={70}
                          outerRadius={95}
                          paddingAngle={2}
                          stroke="none"
                          isAnimationActive={false}
                        >
                          {occupancyData.map((item) => (
                            <Cell
                              key={item.name}
                              fill={item.color}
                            />
                          ))}
                        </Pie>

                        <Tooltip
                          formatter={(value) => [
                            formatNumber(value),
                            "Rooms",
                          ]}
                        />

                      </PieChart>
                    </ResponsiveContainer>

                    <div className="gs-dashboard-chart-center">

                      <strong>
                        {occupancyRate.toFixed(1)}%
                      </strong>

                      <span>Occupancy</span>

                    </div>

                  </div>

                  <div className="gs-dashboard-chart-legend">

                    {occupancyData.map((item) => (

                      <div
                        key={item.name}
                        className="gs-dashboard-legend-row"
                      >

                        <span
                          className="gs-dashboard-legend-dot"
                          style={{
                            backgroundColor: item.color,
                          }}
                        />

                        <span>{item.name}</span>

                        <strong>
                          {formatNumber(item.value)}
                        </strong>

                      </div>

                    ))}

                  </div>

                </div>

              ) : (

                <div className="gs-dashboard-empty">
                  <BedDouble size={36} />
                  <p>No rooms have been registered yet.</p>
                </div>

              )}

              <div className="gs-dashboard-panel-footer">

                <span>
                  {occupiedRooms} of {totalRooms} rooms occupied
                </span>

                {can?.("rooms") && (
                  <Link to="/rooms">
                    View rooms
                    <ArrowUpRight size={15} />
                  </Link>
                )}

              </div>

            </article>


            {/* OPERATIONS PANEL */}

            <article className="gs-dashboard-panel">

              <div className="gs-dashboard-panel-heading">

                <div>
                  <h3>Hotel Operations</h3>
                  <p>Current operational activity</p>
                </div>

                <Clock3 size={21} />

              </div>

              <div className="gs-dashboard-operation-list">

                {operations.map((item) => {

                  const Icon = item.icon;

                  return (

                    <div
                      key={item.key}
                      className="gs-dashboard-operation"
                    >

                      <div
                        className={
                          `gs-operation-icon gs-stat-${item.color}`
                        }
                      >
                        <Icon size={18} />
                      </div>

                      <span>{item.label}</span>

                      <strong>
                        {formatNumber(stats[item.key])}
                      </strong>

                    </div>

                  );

                })}

                {operations.length === 0 && (
                  <p className="gs-dashboard-empty">
                    No additional operational statistics.
                  </p>
                )}

              </div>

            </article>

          </section>


          {/* ADDITIONAL STATISTICS */}

          {secondaryCards.length > 0 && (

            <>

              <div className="gs-dashboard-section-heading">
                <h2>Business Overview</h2>
                <span>Hotel performance</span>
              </div>

              <section className="gs-dashboard-stat-grid">

                {secondaryCards.map((card, index) => (

                  <StatCard
                    key={card.key}
                    title={card.title}
                    value={
                      card.currency
                        ? formatCurrency(stats[card.key])
                        : formatNumber(stats[card.key])
                    }
                    icon={card.icon}
                    color={card.color}
                    description={card.description}
                    delay={Math.min(index * 0.04, 0.3)}
                  />

                ))}

              </section>

            </>

          )}

        </>

      )}


      {/* =====================================
          QUICK ACTIONS
          ===================================== */}

      {quickActions.length > 0 && (

        <section className="gs-dashboard-quick-section">

          <div className="gs-dashboard-section-heading">
            <h2>Quick Actions</h2>
            <span>Manage your workspace</span>
          </div>

          <div className="gs-dashboard-quick-grid">

            {quickActions.map((action) => {

              const Icon = action.icon;

              return (

                <Link
                  key={action.path}
                  to={action.path}
                  className="gs-dashboard-quick-card"
                >

                  <div className="gs-dashboard-quick-icon">
                    <Icon size={24} strokeWidth={1.7} />
                  </div>

                  <div>
                    <h3>{action.title}</h3>
                    <p>{action.description}</p>
                  </div>

                  <ArrowUpRight
                    size={17}
                    className="gs-dashboard-quick-arrow"
                  />

                </Link>

              );

            })}

          </div>

        </section>

      )}


      {/* =====================================
          DASHBOARD FOOTER
          ===================================== */}

      <footer className="gs-dashboard-footer">

        <span>
          GrandStay Hotel Management System
        </span>

        <span>
          <Clock3 size={14} />

          {lastUpdated
            ? `Last updated: ${lastUpdated.toLocaleTimeString("en-IN")}`
            : "Waiting for dashboard data"}
        </span>

      </footer>

    </main>

  );
}
