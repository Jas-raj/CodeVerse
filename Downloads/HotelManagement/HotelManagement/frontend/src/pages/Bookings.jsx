
import { useEffect, useState } from "react";

import {
  CalendarDays,
  CalendarCheck,
  BedDouble,
  Clock,
  Plus,
  Search,
  RefreshCw,
  AlertTriangle,
} from "lucide-react";

import api from "../api/axios";
import Modal from "../components/Modal";
import BookingStatus from "../components/BookingStatus";
import BookingRoomCard from "../components/BookingRoomCard";
import StatCard from "../components/StatCard";

import "../styles/management.css";
import "../styles/bookings.css";

const emptyForm = {
  customer: "",
  room: "",
  check_in: "",
  check_out: "",
  deposit: "0",
  room_type: "",
  min_price: "",
  max_price: "",
};

const money = (value) =>
  Number(value || 0).toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
  });

const formatDate = (value) =>
  value ? new Date(value).toLocaleString("en-IN") : "—";

const localDate = (value) => {
  if (!value) return "";

  const date = new Date(value);

  return new Date(
    date.getTime() - date.getTimezoneOffset() * 60000
  )
    .toISOString()
    .slice(0, 16);
};

const getList = (data) =>
  Array.isArray(data) ? data : data.results || [];

async function fetchAll(endpoint) {
  let url = endpoint;
  let records = [];

  while (url) {
    const { data } = await api.get(url);

    records = [...records, ...getList(data)];

    url = Array.isArray(data) ? null : data.next;
  }

  return records;
}

const getError = (error) => {
  const data = error.response?.data;

  if (typeof data === "string") return data;

  if (data && typeof data === "object") {
    return Object.entries(data)
      .map(([key, value]) =>
        `${key}: ${
          Array.isArray(value)
            ? value.join(", ")
            : typeof value === "object"
            ? JSON.stringify(value)
            : value
        }`
      )
      .join(" | ");
  }

  return error.message || "Something went wrong.";
};

export default function Bookings() {
  const [bookings, setBookings] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [availableRooms, setAvailableRooms] = useState([]);

  const [form, setForm] = useState({ ...emptyForm });
  const [selectedBooking, setSelectedBooking] = useState(null);

  const [modal, setModal] = useState(null);
  const [search, setSearch] = useState("");

  const [statusFilter, setStatusFilter] = useState(
    () =>
      new URLSearchParams(window.location.search)
        .get("status") || "All"
  );

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [searched, setSearched] = useState(false);

  const [paymentAmount, setPaymentAmount] = useState("");
  const [error, setError] = useState("");
  const [modalError, setModalError] = useState("");
  const [success, setSuccess] = useState("");

  // ==========================================
  // LOAD BOOKING DATA
  // ==========================================

  async function loadData() {
    setLoading(true);
    setError("");

    try {
      const [bookingData, customerData] = await Promise.all([
        fetchAll("bookings/"),
        fetchAll("customers/"),
      ]);

      setBookings(bookingData);
      setCustomers(customerData);
    } catch (err) {
      setError(getError(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  // Refresh overdue information every minute

  useEffect(() => {
    if (modal || busy) return;

    const timer = setInterval(async () => {
      try {
        const data = await fetchAll("bookings/");
        setBookings(data);
      } catch (err) {
        console.error("Booking refresh failed", err);
      }
    }, 60000);

    return () => clearInterval(timer);
  }, [modal, busy]);

  // ==========================================
  // BOOKING STATISTICS
  // ==========================================

  const stats = {
    total: bookings.length,

    reserved: bookings.filter(
      (b) => b.status === "Reserved"
    ).length,

    checkedIn: bookings.filter(
      (b) => b.status === "Checked In"
    ).length,

    checkedOut: bookings.filter(
      (b) => b.status === "Checked Out"
    ).length,

    overdue: bookings.filter(
      (b) => b.is_overdue
    ).length,
  };

  const filteredBookings = bookings.filter((booking) => {
    const query = search.toLowerCase();

    const matchesSearch =
      String(booking.customer_name || "")
        .toLowerCase()
        .includes(query) ||
      String(booking.room_number || "")
        .toLowerCase()
        .includes(query) ||
      String(booking.id).includes(query);

    const matchesStatus =
      statusFilter === "All" ||
      (statusFilter === "Overdue"
        ? booking.is_overdue
        : booking.status === statusFilter);

    return matchesSearch && matchesStatus;
  });

  const selectedRoom = availableRooms.find(
    (room) => String(room.id) === String(form.room)
  );

  // ==========================================
  // FORM MANAGEMENT
  // ==========================================

  function updateForm(event) {
    const { name, value } = event.target;

    const availabilityFields = [
      "check_in",
      "check_out",
      "room_type",
      "min_price",
      "max_price",
    ];

    if (
      modal === "create" &&
      availabilityFields.includes(name)
    ) {
      setAvailableRooms([]);
      setSearched(false);

      setForm((previous) => ({
        ...previous,
        [name]: value,
        room: "",
      }));
    } else {
      setForm((previous) => ({
        ...previous,
        [name]: value,
      }));
    }
  }

  function openCreateModal() {
    setForm({ ...emptyForm });
    setAvailableRooms([]);
    setSearched(false);
    setModalError("");
    setSuccess("");
    setSelectedBooking(null);
    setModal("create");
  }

  function openBookingModal(type, booking) {
    setSelectedBooking(booking);
    setModalError("");
    setSuccess("");
    setPaymentAmount("");

    if (type === "reschedule") {
      setForm({
        ...emptyForm,
        check_in: localDate(booking.check_in),
        check_out: localDate(booking.check_out),
      });
    }

    setModal(type);
  }

  function closeModal() {
    if (busy) return;

    setModal(null);
    setSelectedBooking(null);
    setModalError("");
  }

  function validateDates() {
    if (!form.check_in || !form.check_out) {
      throw new Error(
        "Select check-in and check-out dates."
      );
    }

    if (
      new Date(form.check_out) <= new Date(form.check_in)
    ) {
      throw new Error(
        "Check-out must be after check-in."
      );
    }

    if (new Date(form.check_out) <= new Date()) {
      throw new Error(
        "Check-out must be in the future."
      );
    }
  }

  // ==========================================
  // SEARCH AVAILABLE ROOMS
  // ==========================================

  async function searchAvailableRooms() {
    setModalError("");
    setBusy(true);
    setSearched(false);
    setAvailableRooms([]);

    setForm((previous) => ({
      ...previous,
      room: "",
    }));

    try {
      validateDates();

      const params = {
        check_in: new Date(form.check_in).toISOString(),
        check_out: new Date(form.check_out).toISOString(),
      };

      if (form.room_type) {
        params.room_type = form.room_type;
      }

      if (form.min_price !== "") {
        params.min_price = form.min_price;
      }

      if (form.max_price !== "") {
        params.max_price = form.max_price;
      }

      const { data } = await api.get(
        "bookings/available-rooms/",
        { params }
      );

      setAvailableRooms(data.rooms || []);
      setSearched(true);
    } catch (err) {
      setModalError(getError(err));
    } finally {
      setBusy(false);
    }
  }

  // ==========================================
  // CREATE BOOKING
  // ==========================================

  async function createBooking(event) {
    event.preventDefault();

    setBusy(true);
    setModalError("");

    try {
      validateDates();

      if (!form.customer || !selectedRoom) {
        throw new Error(
          "Select a customer and an available room."
        );
      }

      const deposit = Number(form.deposit || 0);

      if (
        !Number.isFinite(deposit) ||
        deposit < 0 ||
        deposit > Number(selectedRoom.estimated_total)
      ) {
        throw new Error(
          "Deposit must be between zero and the estimated total."
        );
      }

      await api.post("bookings/", {
        customer: Number(form.customer),
        room: Number(form.room),
        check_in: new Date(form.check_in).toISOString(),
        check_out: new Date(form.check_out).toISOString(),
        deposit: form.deposit || "0",
      });

      setModal(null);
      setSuccess("Booking created successfully.");

      await loadData();
    } catch (err) {
      setModalError(getError(err));
    } finally {
      setBusy(false);
    }
  }

  // ==========================================
  // RESCHEDULE BOOKING
  // ==========================================

  async function rescheduleBooking(event) {
    event.preventDefault();

    setBusy(true);
    setModalError("");

    try {
      validateDates();

      if (new Date(form.check_in) < new Date()) {
        throw new Error(
          "New check-in must not be in the past."
        );
      }

      await api.post(
        `bookings/${selectedBooking.id}/reschedule/`,
        {
          check_in: new Date(form.check_in).toISOString(),
          check_out: new Date(form.check_out).toISOString(),
        }
      );

      setModal(null);
      setSuccess("Booking rescheduled successfully.");

      await loadData();
    } catch (err) {
      setModalError(getError(err));
    } finally {
      setBusy(false);
    }
  }

  // ==========================================
  // RECORD PAYMENT
  // ==========================================

  async function recordPayment(event) {
    event.preventDefault();

    setBusy(true);
    setModalError("");

    try {
      await api.post(
        `bookings/${selectedBooking.id}/payment/`,
        {
          amount: paymentAmount,
        }
      );

      setModal(null);
      setSuccess("Payment recorded successfully.");

      await loadData();
    } catch (err) {
      setModalError(getError(err));
    } finally {
      setBusy(false);
    }
  }

  // ==========================================
  // BOOKING ACTIONS
  // ==========================================

  async function performAction(booking, action) {
    const labels = {
      "check-in": "check in this guest",
      "check-out": "check out this guest",
      cancel: "cancel this reservation",
    };

    if (
      !window.confirm(
        `Are you sure you want to ${labels[action]}?`
      )
    ) {
      return;
    }

    setBusy(true);
    setError("");
    setSuccess("");

    try {
      await api.post(
        `bookings/${booking.id}/${action}/`
      );

      const messages = {
        "check-in": "Guest checked in successfully.",
        "check-out": "Guest checked out successfully.",
        cancel: "Reservation cancelled successfully.",
      };

      setSuccess(messages[action]);

      await loadData();
    } catch (err) {
      setError(getError(err));
    } finally {
      setBusy(false);
    }
  }

  // ==========================================
  // DOWNLOAD / VIEW INVOICE
  // ==========================================

  async function invoice(booking, preview = false) {
    setError("");

    const tab = preview
      ? window.open("", "_blank")
      : null;

    if (preview && !tab) {
      setError("Allow popups to preview the invoice.");
      return;
    }

    if (tab) tab.opener = null;

    try {
      const response = await api.get(
        `bookings/${booking.id}/invoice/`,
        {
          responseType: "blob",
        }
      );

      const url = URL.createObjectURL(
        new Blob([response.data], {
          type: "application/pdf",
        })
      );

      if (preview) {
        tab.location.href = url;
      } else {
        const link = document.createElement("a");

        link.href = url;

        link.download =
          `GrandStay_INV-${String(booking.id).padStart(6, "0")}.pdf`;

        document.body.appendChild(link);
        link.click();
        link.remove();
      }

      setTimeout(
        () => URL.revokeObjectURL(url),
        60000
      );
    } catch (err) {
      if (tab) tab.close();

      setError("Unable to retrieve invoice.");
    }
  }

  // ==========================================
  // RENDER PAGE
  // ==========================================

  return (
    <div className="gs-bookings-page advanced-bookings">

      {/* Page Header */}

      <div className="gs-bookings-header">
        <div>
          <h1>Reservations</h1>

          <p>
            Manage reservations, guest stays and payments
          </p>
        </div>

        <button
          className="primary-button"
          onClick={openCreateModal}
          disabled={busy}
        >
          <Plus size={18} />
          New Booking
        </button>
      </div>

      {/* Notifications */}

      {success && (
        <div className="success-message">
          {success}
        </div>
      )}

      {error && (
        <div className="error-message">
          {error}
        </div>
      )}

      {/* Statistics */}

      <div className="gs-bookings-stat-grid">
        {[
          [
            "Total Bookings",
            stats.total,
            CalendarDays,
            "gold",
          ],
          [
            "Reserved",
            stats.reserved,
            CalendarCheck,
            "blue",
          ],
          [
            "Checked In",
            stats.checkedIn,
            BedDouble,
            "green",
          ],
          [
            "Checked Out",
            stats.checkedOut,
            CalendarCheck,
            "gold",
          ],
          [
            "Overdue",
            stats.overdue,
            Clock,
            "red",
          ],
        ].map(([title, value, icon, color], index) => (
          <StatCard
            key={title}
            title={title}
            value={value}
            icon={icon}
            color={color}
            delay={index * 0.04}
          />
        ))}
      </div>

      {/* Overdue Warning */}

      {stats.overdue > 0 && (
        <div className="overdue-alert">
          <AlertTriangle size={24} />

          <div>
            <strong>
              {stats.overdue} overdue checkout(s)
            </strong>

            <p>
              These guests have exceeded their scheduled
              checkout time.
            </p>
          </div>

          <button
            onClick={() => setStatusFilter("Overdue")}
          >
            View Overdue
          </button>
        </div>
      )}

      {/* Booking Table */}

      <div className="dashboard-panel">

        {/* Search and Filters */}

        <div className="gs-bookings-toolbar">

          <div className="gs-bookings-search">
            <Search size={18} />

            <input
              aria-label="Search bookings"
              placeholder="Search customer, room or booking..."
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
            />
          </div>

          <select
            className="filter-select"
            aria-label="Booking status"
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(event.target.value)
            }
          >
            <option value="All">
              All Statuses
            </option>

            <option value="Reserved">
              Reserved
            </option>

            <option value="Checked In">
              Checked In
            </option>

            <option value="Checked Out">
              Checked Out
            </option>

            <option value="Cancelled">
              Cancelled
            </option>

            <option value="Overdue">
              Overdue
            </option>
          </select>

          <button
            className="secondary-button"
            onClick={loadData}
            disabled={loading || busy}
          >
            <RefreshCw size={16} />
            Refresh
          </button>
        </div>

        {loading ? (
          <div className="loading-state">
            Loading bookings...
          </div>
        ) : (
          <div className="gs-bookings-table-wrapper">

            <table className="gs-bookings-table booking-table">

              <thead>
                <tr>
                  <th>ID</th>
                  <th>Customer</th>
                  <th>Room</th>
                  <th>Check-in</th>
                  <th>Check-out</th>
                  <th>Total</th>
                  <th>Balance</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>

                {filteredBookings.map((booking) => (
                  <tr
                    key={booking.id}
                    className={
                      booking.is_overdue
                        ? "overdue-row"
                        : ""
                    }
                  >

                    <td>#{booking.id}</td>

                    {/* Guest Avatar */}

                    <td>
                      <div className="gs-booking-guest">

                        <div
                          className="gs-booking-avatar"
                          aria-hidden="true"
                        >
                          {(booking.customer_name || "Guest")
                            .trim()
                            .split(/\s+/)
                            .slice(0, 2)
                            .map((part) =>
                              part[0]?.toUpperCase()
                            )
                            .join("")}
                        </div>

                        <div className="gs-booking-guest-info">
                          <strong>
                            {booking.customer_name}
                          </strong>

                          <span>Guest</span>
                        </div>

                      </div>
                    </td>

                    {/* Room Information */}

                    <td>
                      {booking.room_number}

                      <small className="booking-subtext">
                        {booking.room_type}
                      </small>
                    </td>

                    <td>
                      {formatDate(booking.check_in)}
                    </td>

                    <td>
                      {formatDate(booking.check_out)}
                    </td>

                    <td>
                      {money(booking.total_amount)}
                    </td>

                    <td>
                      <span
                        className={
                          Number(booking.balance) > 0
                            ? "balance-due"
                            : "balance-paid"
                        }
                      >
                        {money(booking.balance)}
                      </span>
                    </td>

                    {/* Booking Status */}

                    <td>
                      <BookingStatus
                        status={booking.status}
                        isOverdue={booking.is_overdue}
                      />

                      {booking.is_overdue && (
                        <span className="overdue-badge">
                          <Clock size={12} />
                          {booking.overdue_duration}
                        </span>
                      )}
                    </td>

                    {/* Booking Actions */}

                    <td>
                      <div className="booking-actions gs-booking-actions">

                        <button
                          className="gs-booking-action"
                          onClick={() =>
                            openBookingModal(
                              "details",
                              booking
                            )
                          }
                        >
                          View
                        </button>

                        {booking.status === "Reserved" && (
                          <>

                            <button
                              className="gs-booking-action"
                              disabled={
                                busy ||
                                Date.now() <
                                  new Date(booking.check_in) ||
                                Date.now() >=
                                  new Date(booking.check_out)
                              }
                              onClick={() =>
                                performAction(
                                  booking,
                                  "check-in"
                                )
                              }
                            >
                              Check In
                            </button>

                            <button
                              className="gs-booking-action"
                              disabled={busy}
                              onClick={() =>
                                openBookingModal(
                                  "reschedule",
                                  booking
                                )
                              }
                            >
                              Reschedule
                            </button>

                            <button
                              className="gs-booking-action danger-action"
                              disabled={
                                busy ||
                                Number(booking.deposit) > 0
                              }
                              onClick={() =>
                                performAction(
                                  booking,
                                  "cancel"
                                )
                              }
                            >
                              Cancel
                            </button>

                          </>
                        )}

                        {booking.status === "Checked In" && (
                          <button
                            className="gs-booking-action"
                            disabled={
                              busy ||
                              Number(booking.balance) !== 0
                            }
                            onClick={() =>
                              performAction(
                                booking,
                                "check-out"
                              )
                            }
                          >
                            Check Out
                          </button>
                        )}

                        {["Reserved", "Checked In"].includes(
                          booking.status
                        ) &&
                          Number(booking.balance) > 0 && (
                            <button
                              className="gs-booking-action payment-action"
                              disabled={busy}
                              onClick={() =>
                                openBookingModal(
                                  "payment",
                                  booking
                                )
                              }
                            >
                              Pay
                            </button>
                          )}

                        <button
                          className="gs-booking-action"
                          onClick={() => invoice(booking)}
                        >
                          Invoice
                        </button>

                        <button
                          className="gs-booking-action"
                          onClick={() =>
                            invoice(booking, true)
                          }
                        >
                          Preview / Print
                        </button>

                      </div>
                    </td>

                  </tr>
                ))}

                {filteredBookings.length === 0 && (
                  <tr>
                    <td
                      colSpan={9}
                      className="empty-state"
                    >
                      No bookings found.
                    </td>
                  </tr>
                )}

              </tbody>
            </table>
          </div>
        )}

        <div className="table-footer">
          Showing {filteredBookings.length} of{" "}
          {bookings.length} bookings
        </div>

      </div>

      {/* ======================================
          CREATE BOOKING MODAL
          ====================================== */}

      {modal === "create" && (
        <Modal
          title="Create New Booking"
          onClose={closeModal}
        >

          <form
            className="management-form gs-booking-form"
            onSubmit={createBooking}
          >

            {modalError && (
              <div className="error-message">
                {modalError}
              </div>
            )}

            <fieldset
              disabled={busy}
              className="booking-fieldset"
            >

              <div className="form-grid">

                {/* Customer Selection */}

                <div className="form-field full-width">
                  <label>Customer</label>

                  <select
                    name="customer"
                    value={form.customer}
                    onChange={updateForm}
                    required
                  >
                    <option value="">
                      Select Customer
                    </option>

                    {customers.map((customer) => (
                      <option
                        key={customer.id}
                        value={customer.id}
                      >
                        {customer.name} — {customer.phone}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Check-in */}

                <div className="form-field">
                  <label>Check-in</label>

                  <input
                    type="datetime-local"
                    name="check_in"
                    value={form.check_in}
                    onChange={updateForm}
                    required
                  />
                </div>

                {/* Check-out */}

                <div className="form-field">
                  <label>Check-out</label>

                  <input
                    type="datetime-local"
                    name="check_out"
                    value={form.check_out}
                    onChange={updateForm}
                    required
                  />
                </div>

                {/* Room Type */}

                <div className="form-field full-width">
                  <label>Room Type</label>

                  <select
                    name="room_type"
                    value={form.room_type}
                    onChange={updateForm}
                  >
                    <option value="">
                      All Room Types
                    </option>

                    {[
                      "Single",
                      "Double",
                      "Deluxe",
                      "Suite",
                    ].map((type) => (
                      <option key={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Minimum Price */}

                <div className="form-field">
                  <label>Minimum Nightly Price</label>

                  <input
                    type="number"
                    name="min_price"
                    min="0"
                    step="0.01"
                    value={form.min_price}
                    onChange={updateForm}
                  />
                </div>

                {/* Maximum Price */}

                <div className="form-field">
                  <label>Maximum Nightly Price</label>

                  <input
                    type="number"
                    name="max_price"
                    min="0"
                    step="0.01"
                    value={form.max_price}
                    onChange={updateForm}
                  />
                </div>

              </div>

              {/* Search Available Rooms */}

              <button
                type="button"
                className="primary-button availability-button"
                onClick={searchAvailableRooms}
              >
                <Search size={18} />

                {busy
                  ? "Searching..."
                  : "Search Available Rooms"}
              </button>

              {/* Photographic Room Selection */}

              {searched && (
                <div className="availability-results">

                  <h4>
                    {availableRooms.length} room(s) available
                  </h4>

                  {availableRooms.length === 0 && (
                    <p>
                      No rooms match the selected dates
                      and filters.
                    </p>
                  )}

                  <div className="gs-booking-room-grid">

                    {availableRooms.map((room) => (
                      <BookingRoomCard
                        key={room.id}
                        room={room}
                        nights={room.nights}
                        disabled={busy}
                        selected={
                          String(form.room) ===
                          String(room.id)
                        }
                        onSelect={(chosen) =>
                          setForm((previous) => ({
                            ...previous,
                            room: String(chosen.id),
                          }))
                        }
                      />
                    ))}

                  </div>
                </div>
              )}

              {/* Billing Summary */}

              {selectedRoom && (
                <div className="booking-price-summary gs-booking-billing">

                  <div>
                    <span>Estimated total</span>

                    <strong>
                      {money(selectedRoom.estimated_total)}
                    </strong>
                  </div>

                  <div className="form-field">

                    <label>Initial Deposit</label>

                    <input
                      type="number"
                      name="deposit"
                      min="0"
                      max={selectedRoom.estimated_total}
                      step="0.01"
                      value={form.deposit}
                      onChange={updateForm}
                    />

                  </div>

                  <div>
                    <span>Remaining Balance</span>

                    <strong>
                      {money(
                        Number(selectedRoom.estimated_total) -
                        Number(form.deposit || 0)
                      )}
                    </strong>
                  </div>

                  <small>
                    Final availability and price are
                    validated by the server.
                  </small>

                </div>
              )}

            </fieldset>

            {/* Modal Buttons */}

            <div className="modal-actions">

              <button
                type="button"
                className="secondary-button"
                onClick={closeModal}
                disabled={busy}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="primary-button"
                disabled={busy || !selectedRoom}
              >
                {busy
                  ? "Please wait..."
                  : "Create Booking"}
              </button>

            </div>

          </form>
        </Modal>
      )}

      {/* ======================================
          RESCHEDULE BOOKING MODAL
          ====================================== */}

      {modal === "reschedule" && selectedBooking && (
        <Modal
          title="Reschedule Reservation"
          onClose={closeModal}
        >

          <form
            className="management-form"
            onSubmit={rescheduleBooking}
          >

            {modalError && (
              <div className="error-message">
                {modalError}
              </div>
            )}

            <div className="booking-info-panel">

              <strong>
                Booking #{selectedBooking.id}
              </strong>

              <p>
                {selectedBooking.customer_name}
              </p>

              <p>
                Room {selectedBooking.room_number}
              </p>

              <p>
                Current total:{" "}
                {money(selectedBooking.total_amount)}
              </p>

              <p>
                Already paid:{" "}
                {money(selectedBooking.deposit)}
              </p>

            </div>

            <fieldset
              disabled={busy}
              className="booking-fieldset"
            >

              <div className="form-grid">

                <div className="form-field">

                  <label>New Check-in</label>

                  <input
                    type="datetime-local"
                    name="check_in"
                    value={form.check_in}
                    onChange={updateForm}
                    required
                  />

                </div>

                <div className="form-field">

                  <label>New Check-out</label>

                  <input
                    type="datetime-local"
                    name="check_out"
                    value={form.check_out}
                    onChange={updateForm}
                    required
                  />

                </div>

              </div>

            </fieldset>

            <div className="booking-notice">
              The server will verify availability and
              recalculate charges using the current room
              price. Existing payments will be preserved.
            </div>

            <div className="modal-actions">

              <button
                type="button"
                className="secondary-button"
                onClick={closeModal}
                disabled={busy}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="primary-button"
                disabled={busy}
              >
                Confirm Reschedule
              </button>

            </div>

          </form>
        </Modal>
      )}

      {/* ======================================
          PAYMENT MODAL
          ====================================== */}

      {modal === "payment" && selectedBooking && (
        <Modal
          title="Record Payment"
          onClose={closeModal}
        >

          <form
            className="management-form"
            onSubmit={recordPayment}
          >

            {modalError && (
              <div className="error-message">
                {modalError}
              </div>
            )}

            <div className="booking-price-summary">

              <div>
                <span>Total Amount</span>

                <strong>
                  {money(selectedBooking.total_amount)}
                </strong>
              </div>

              <div>
                <span>Already Paid</span>

                <strong>
                  {money(selectedBooking.deposit)}
                </strong>
              </div>

              <div>
                <span>Outstanding Balance</span>

                <strong className="balance-due">
                  {money(selectedBooking.balance)}
                </strong>
              </div>

            </div>

            <div className="form-field">

              <label>Payment Amount</label>

              <input
                type="number"
                min="0.01"
                max={selectedBooking.balance}
                step="0.01"
                value={paymentAmount}
                disabled={busy}
                onChange={(event) =>
                  setPaymentAmount(event.target.value)
                }
                required
              />

            </div>

            <button
              type="button"
              className="secondary-button"
              disabled={busy}
              onClick={() =>
                setPaymentAmount(selectedBooking.balance)
              }
            >
              Pay Full Balance
            </button>

            <div className="modal-actions">

              <button
                type="button"
                className="secondary-button"
                disabled={busy}
                onClick={closeModal}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="primary-button"
                disabled={busy}
              >
                Record Payment
              </button>

            </div>

          </form>
        </Modal>
      )}

      {/* ======================================
          BOOKING DETAILS MODAL
          ====================================== */}

      {modal === "details" && selectedBooking && (
        <Modal
          title={`Booking #${selectedBooking.id}`}
          onClose={closeModal}
        >

          <div className="detail-grid">

            {[
              [
                "Customer",
                selectedBooking.customer_name,
              ],
              [
                "Room",
                selectedBooking.room_number,
              ],
              [
                "Room Type",
                selectedBooking.room_type,
              ],
              [
                "Status",
                selectedBooking.status,
              ],
              [
                "Scheduled Check-in",
                formatDate(selectedBooking.check_in),
              ],
              [
                "Scheduled Check-out",
                formatDate(selectedBooking.check_out),
              ],
              [
                "Actual Check-in",
                formatDate(selectedBooking.actual_check_in),
              ],
              [
                "Actual Check-out",
                formatDate(selectedBooking.actual_check_out),
              ],
              [
                "Nights",
                selectedBooking.nights,
              ],
              [
                "Total Amount",
                money(selectedBooking.total_amount),
              ],
              [
                "Paid",
                money(selectedBooking.deposit),
              ],
              [
                "Balance",
                money(selectedBooking.balance),
              ],
              [
                "Overdue",
                selectedBooking.is_overdue
                  ? selectedBooking.overdue_duration
                  : "No",
              ],
            ].map(([label, value]) => (
              <div
                className="detail-item"
                key={label}
              >

                <label>{label}</label>

                <p>{value}</p>

              </div>
            ))}

          </div>

          <div className="modal-actions">

            <button
              className="secondary-button"
              onClick={() =>
                invoice(selectedBooking, true)
              }
            >
              Preview / Print
            </button>

            <button
              className="primary-button"
              onClick={() =>
                invoice(selectedBooking)
              }
            >
              Download Invoice
            </button>

          </div>

        </Modal>
      )}

    </div>
  );
}
