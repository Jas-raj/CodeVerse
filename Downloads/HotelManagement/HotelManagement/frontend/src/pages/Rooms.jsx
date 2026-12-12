
import {
  useState,
  useEffect,
  useMemo,
  useCallback,
  useRef,
} from "react";

import { Link } from "react-router-dom";

import {
  BedDouble,
  DoorOpen,
  Users,
  Wrench,
  Plus,
  Search,
  LayoutGrid,
  List,
  RefreshCw,
  Pencil,
  Trash2,
  Brush,
  CircleAlert,
  X,
} from "lucide-react";

import api from "../api/axios";
import { useAuth } from "../context/AuthContext";

import StatCard from "../components/StatCard";

import RoomCard, {
  ROOM_IMAGES,
  formatRoomPrice,
} from "../components/RoomCard";

import "../styles/theme.css";
import "../styles/rooms.css";

const ROOM_TYPES = [
  "Single",
  "Double",
  "Deluxe",
  "Suite",
];

const AVAILABILITY = [
  "Available",
  "Occupied",
  "Maintenance",
];

const EMPTY_FORM = {
  room_number: "",
  room_type: "Single",
  price: "",
  availability: "Available",
};

function getErrorMessage(error) {
  const data = error.response?.data;

  if (typeof data === "string") {
    return data;
  }

  if (typeof data?.detail === "string") {
    return data.detail;
  }

  if (data && typeof data === "object") {
    return Object.entries(data)
      .map(([key, value]) =>
        `${key.replaceAll("_", " ")}: ${
          Array.isArray(value)
            ? value.join(", ")
            : String(value)
        }`
      )
      .join(" | ");
  }

  return "Unable to complete the request. Please try again.";
}

export default function Rooms() {

  const { can } = useAuth();

  const canManage = can?.("manageRooms") ?? false;

  const canHousekeeping =
    can?.("housekeeping") ?? false;

  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [availabilityFilter, setAvailabilityFilter] =
    useState("");
  const [cleaningFilter, setCleaningFilter] =
    useState("");

  const [view, setView] = useState(() => {
    try {
      return localStorage.getItem("grandstay-room-view")
        === "table"
        ? "table"
        : "grid";
    } catch {
      return "grid";
    }
  });

  const [editingRoom, setEditingRoom] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [modalOpen, setModalOpen] = useState(false);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const requestRef = useRef(null);
  const dialogRef = useRef(null);

  // =========================================
  // FETCH ROOM INVENTORY
  // =========================================

  const fetchRooms = useCallback(async () => {

    requestRef.current?.abort();

    const controller = new AbortController();

    requestRef.current = controller;

    setRefreshing(true);
    setError("");

    try {
      let page = 1;
      let allRooms = [];

      while (true) {

        const response = await api.get("rooms/", {
          params: { page },
          signal: controller.signal,
        });

        const data = response.data;

        if (Array.isArray(data)) {
          allRooms = data;
          break;
        }

        if (!Array.isArray(data.results)) {
          throw new Error("Invalid room API response.");
        }

        allRooms.push(...data.results);

        if (!data.next) break;

        page += 1;
      }

      if (!controller.signal.aborted) {
        setRooms(allRooms);
      }

    } catch (err) {

      if (!controller.signal.aborted) {
        setError(getErrorMessage(err));
      }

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

    fetchRooms();

    const interval = window.setInterval(() => {
      if (
        document.visibilityState === "visible" &&
        !requestRef.current
      ) {
        fetchRooms();
      }
    }, 60000);

    return () => {
      window.clearInterval(interval);
      requestRef.current?.abort();
    };

  }, [fetchRooms]);

  useEffect(() => {
    try {
      localStorage.setItem(
        "grandstay-room-view",
        view
      );
    } catch {
      // Continue if local storage is unavailable.
    }
  }, [view]);

  useEffect(() => {
    const dialog = dialogRef.current;

    if (modalOpen && dialog && !dialog.open) {
      dialog.showModal();
    } else if (!modalOpen && dialog?.open) {
      dialog.close();
    }
  }, [modalOpen]);

  // =========================================
  // ROOM STATISTICS
  // =========================================

  const stats = useMemo(() => ({
    total: rooms.length,

    available: rooms.filter(
      room => room.availability === "Available"
    ).length,

    occupied: rooms.filter(
      room => room.availability === "Occupied"
    ).length,

    maintenance: rooms.filter(
      room => room.availability === "Maintenance"
    ).length,

    clean: rooms.filter(
      room => room.cleaning_status === "Clean"
    ).length,

    dirty: rooms.filter(
      room => room.cleaning_status === "Dirty"
    ).length,

  }), [rooms]);

  const statCards = [
    {
      title: "Total Rooms",
      value: stats.total,
      icon: BedDouble,
      color: "blue",
    },
    {
      title: "Available Rooms",
      value: stats.available,
      icon: DoorOpen,
      color: "green",
    },
    {
      title: "Occupied Rooms",
      value: stats.occupied,
      icon: Users,
      color: "gold",
    },
    {
      title: "Maintenance",
      value: stats.maintenance,
      icon: Wrench,
      color: "red",
    },
  ];

  // =========================================
  // SEARCH AND FILTERS
  // =========================================

  const filteredRooms = useMemo(() => {

    const query = search.trim().toLowerCase();

    return rooms.filter(room => {

      const matchesSearch =
        String(room.room_number)
          .toLowerCase()
          .includes(query) ||
        room.room_type
          .toLowerCase()
          .includes(query);

      return (
        matchesSearch &&
        (!typeFilter ||
          room.room_type === typeFilter) &&
        (!availabilityFilter ||
          room.availability === availabilityFilter) &&
        (!cleaningFilter ||
          room.cleaning_status === cleaningFilter)
      );

    }).sort((a, b) =>
      String(a.room_number).localeCompare(
        String(b.room_number),
        undefined,
        { numeric: true }
      )
    );

  }, [
    rooms,
    search,
    typeFilter,
    availabilityFilter,
    cleaningFilter,
  ]);

  function clearFilters() {
    setSearch("");
    setTypeFilter("");
    setAvailabilityFilter("");
    setCleaningFilter("");
  }

  // =========================================
  // CREATE AND EDIT ROOMS
  // =========================================

  function openCreate() {
    if (!canManage) return;

    setEditingRoom(null);
    setForm({ ...EMPTY_FORM });
    setFormError("");
    setSuccess("");
    setModalOpen(true);
  }

  function openEdit(room) {
    if (!canManage) return;

    setEditingRoom(room);

    setForm({
      room_number: room.room_number,
      room_type: room.room_type,
      price: String(room.price),
      availability: room.availability,
    });

    setFormError("");
    setSuccess("");
    setModalOpen(true);
  }

  function closeModal() {
    if (saving) return;

    setModalOpen(false);
    setFormError("");
    setEditingRoom(null);
  }

  function updateField(event) {
    const { name, value } = event.target;

    setForm(previous => ({
      ...previous,
      [name]: value,
    }));
  }

  async function handleSubmit(event) {

    event.preventDefault();

    if (!canManage || saving) return;

    setFormError("");

    if (!form.room_number.trim()) {
      setFormError("Room number is required.");
      return;
    }

    if (
      !form.price ||
      !Number.isFinite(Number(form.price)) ||
      Number(form.price) <= 0
    ) {
      setFormError("Enter a valid positive room price.");
      return;
    }

    const payload = {
      room_number: form.room_number.trim(),
      room_type: form.room_type,
      price: form.price,
      availability: form.availability,
    };

    // Occupancy must be controlled by bookings.
    // Do not send manual availability changes
    // for an occupied room.

    if (editingRoom?.availability === "Occupied") {
      delete payload.availability;
    }

    setSaving(true);

    try {

      if (editingRoom) {

        await api.patch(
          `rooms/${editingRoom.id}/`,
          payload
        );

        setSuccess("Room updated successfully.");

      } else {

        await api.post("rooms/", payload);

        setSuccess("Room created successfully.");

      }

      setModalOpen(false);
      setEditingRoom(null);

      await fetchRooms();

    } catch (err) {

      setFormError(getErrorMessage(err));

    } finally {

      setSaving(false);

    }

  }

  // =========================================
  // DELETE ROOM
  // =========================================

  async function handleDelete(room) {

    if (
      !canManage ||
      deleting ||
      room.availability === "Occupied"
    ) return;

    const confirmed = window.confirm(
      `Are you sure you want to delete Room ${room.room_number}?`
    );

    if (!confirmed) return;

    setDeleting(true);
    setError("");
    setSuccess("");

    try {

      await api.delete(`rooms/${room.id}/`);

      setSuccess(
        `Room ${room.room_number} deleted successfully.`
      );

      await fetchRooms();

    } catch (err) {

      setError(getErrorMessage(err));

    } finally {

      setDeleting(false);

    }

  }

  // =========================================
  // RENDER PAGE
  // =========================================

  return (

    <main className="gs-rooms-page">

      <header className="gs-rooms-header">

        <div>
          <h1>Room Management</h1>
          <p>
            Manage room inventory, availability
            and cleaning status.
          </p>
        </div>

        <div className="gs-rooms-header-actions">

          <button
            type="button"
            className="gs-button gs-button-secondary"
            onClick={fetchRooms}
            disabled={refreshing}
          >
            <RefreshCw
              size={17}
              className={
                refreshing ? "gs-rooms-spin" : ""
              }
            />
            Refresh
          </button>

          {canManage && (
            <button
              type="button"
              className="gs-button gs-button-primary"
              onClick={openCreate}
            >
              <Plus size={19} />
              Add Room
            </button>
          )}

        </div>

      </header>

      {/* Status messages */}

      {error && (
        <div className="gs-rooms-message gs-rooms-error"
          role="alert">
          <CircleAlert size={19} />
          <span>{error}</span>
          <button
            type="button"
            aria-label="Dismiss error"
            onClick={() => setError("")}
          >
            <X size={17} />
          </button>
        </div>
      )}

      {success && (
        <div className="gs-rooms-message gs-rooms-success"
          role="status">
          <span>{success}</span>
          <button
            type="button"
            aria-label="Dismiss message"
            onClick={() => setSuccess("")}
          >
            <X size={17} />
          </button>
        </div>
      )}

      {/* Inventory overview */}

      <section className="gs-rooms-stat-grid">

        {statCards.map((card, index) => (
          <StatCard
            key={card.title}
            {...card}
            value={loading ? "—" : card.value}
            delay={index * 0.05}
          />
        ))}

      </section>

      {/* Cleaning overview */}

      <div className="gs-rooms-cleaning-summary">

        <span className="gs-room-clean">
          <span className="gs-room-status-dot" />
          {loading ? "—" : stats.clean} Clean Rooms
        </span>

        <span className="gs-room-dirty">
          <span className="gs-room-status-dot" />
          {loading ? "—" : stats.dirty} Dirty Rooms
        </span>

        {canHousekeeping && (
          <Link to="/housekeeping">
            <Brush size={16} />
            Housekeeping
          </Link>
        )}

      </div>

      {/* Filters */}

      <section className="gs-rooms-toolbar">

        <div className="gs-rooms-search">

          <Search size={19} />

          <input
            type="search"
            aria-label="Search rooms"
            placeholder="Search rooms..."
            value={search}
            onChange={event =>
              setSearch(event.target.value)
            }
          />

        </div>

        <select
          aria-label="Room type"
          value={typeFilter}
          onChange={event =>
            setTypeFilter(event.target.value)
          }
        >
          <option value="">All Types</option>

          {ROOM_TYPES.map(type => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </select>

        <select
          aria-label="Availability"
          value={availabilityFilter}
          onChange={event =>
            setAvailabilityFilter(event.target.value)
          }
        >
          <option value="">All Statuses</option>

          {AVAILABILITY.map(status => (
            <option key={status} value={status}>
              {status}
            </option>
          ))}
        </select>

        <select
          aria-label="Cleaning status"
          value={cleaningFilter}
          onChange={event =>
            setCleaningFilter(event.target.value)
          }
        >
          <option value="">All Cleaning Statuses</option>
          <option value="Clean">Clean</option>
          <option value="Dirty">Dirty</option>
        </select>

        <button
          type="button"
          className="gs-rooms-clear"
          onClick={clearFilters}
        >
          Clear
        </button>

        <div className="gs-rooms-view-toggle">

          <button
            type="button"
            title="Grid view"
            aria-label="Grid view"
            aria-pressed={view === "grid"}
            className={view === "grid" ? "active" : ""}
            onClick={() => setView("grid")}
          >
            <LayoutGrid size={19} />
          </button>

          <button
            type="button"
            title="Table view"
            aria-label="Table view"
            aria-pressed={view === "table"}
            className={view === "table" ? "active" : ""}
            onClick={() => setView("table")}
          >
            <List size={20} />
          </button>

        </div>

      </section>

      <div className="gs-rooms-results">
        Showing {filteredRooms.length} of {rooms.length} rooms
      </div>

      {/* Loading and empty states */}

      {loading ? (

        <div className="gs-rooms-empty" role="status">
          <RefreshCw size={30} className="gs-rooms-spin" />
          <p>Loading room inventory...</p>
        </div>

      ) : filteredRooms.length === 0 ? (

        <div className="gs-rooms-empty">
          <BedDouble size={45} />
          <h3>No rooms found</h3>
          <p>
            Add a room or adjust your search filters.
          </p>

          <button
            type="button"
            className="gs-button gs-button-secondary"
            onClick={clearFilters}
          >
            Clear Filters
          </button>
        </div>

      ) : view === "grid" ? (

        /* Photographic grid view */

        <section className="gs-rooms-grid">

          {filteredRooms.map(room => (
            <RoomCard
              key={room.id}
              room={room}
              canManage={canManage}
              canHousekeeping={canHousekeeping}
              onEdit={openEdit}
              onDelete={handleDelete}
            />
          ))}

        </section>

      ) : (

        /* Traditional table view */

        <div className="gs-rooms-table-wrapper">

          <table className="gs-rooms-table">

            <thead>
              <tr>
                <th>Room</th>
                <th>Room Type</th>
                <th>Price / Night</th>
                <th>Availability</th>
                <th>Cleaning Status</th>
                {canManage && <th>Actions</th>}
              </tr>
            </thead>

            <tbody>

              {filteredRooms.map(room => (

                <tr key={room.id}>

                  <td>
                    <div className="gs-rooms-table-room">

                      <img
                        src={
                          ROOM_IMAGES[room.room_type] ||
                          ROOM_IMAGES.Deluxe
                        }
                        alt=""
                        loading="lazy"
                      />

                      <strong>
                        {room.room_number}
                      </strong>

                    </div>
                  </td>

                  <td>{room.room_type}</td>

                  <td>
                    {formatRoomPrice(room.price)}
                  </td>

                  <td>
                    <span
                      className={`gs-room-status gs-room-status-${room.availability.toLowerCase()}`}
                    >
                      <span className="gs-room-status-dot" />
                      {room.availability}
                    </span>
                  </td>

                  <td>
                    <span
                      className={
                        room.cleaning_status === "Clean"
                          ? "gs-room-clean"
                          : "gs-room-dirty"
                      }
                    >
                      {room.cleaning_status}
                    </span>
                  </td>

                  {canManage && (
                    <td>
                      <div className="gs-room-actions">

                        <button
                          type="button"
                          className="gs-room-icon-button"
                          aria-label={`Edit room ${room.room_number}`}
                          onClick={() => openEdit(room)}
                        >
                          <Pencil size={17} />
                        </button>

                        {room.availability !== "Occupied" && (
                          <button
                            type="button"
                            className="gs-room-icon-button gs-room-delete"
                            aria-label={`Delete room ${room.room_number}`}
                            disabled={deleting}
                            onClick={() => handleDelete(room)}
                          >
                            <Trash2 size={17} />
                          </button>
                        )}

                      </div>
                    </td>
                  )}

                </tr>

              ))}

            </tbody>

          </table>

        </div>

      )}

      {/* Add/Edit room dialog */}

      <dialog
        ref={dialogRef}
        className="gs-room-dialog"
        onCancel={event => {
          event.preventDefault();
          closeModal();
        }}
        aria-labelledby="gs-room-dialog-title"
      >

        <div className="gs-room-modal-header">

          <h2 id="gs-room-dialog-title">
            {editingRoom ? "Edit Room" : "Add New Room"}
          </h2>

          <button
            type="button"
            className="gs-room-icon-button"
            aria-label="Close dialog"
            onClick={closeModal}
            disabled={saving}
          >
            <X size={21} />
          </button>

        </div>

        <form
          className="gs-room-form"
          onSubmit={handleSubmit}
        >

          {formError && (
            <div className="gs-rooms-message gs-rooms-error"
              role="alert">
              {formError}
            </div>
          )}

          <label>
            Room Number
            <input
              className="gs-input"
              name="room_number"
              value={form.room_number}
              onChange={updateField}
              maxLength={10}
              placeholder="e.g. 101"
              required
              disabled={saving}
            />
          </label>

          <label>
            Room Type
            <select
              className="gs-input"
              name="room_type"
              value={form.room_type}
              onChange={updateField}
              disabled={saving}
            >
              {ROOM_TYPES.map(type => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </label>

          <img
            className="gs-room-form-image"
            src={ROOM_IMAGES[form.room_type]}
            alt={`Representative ${form.room_type} room`}
          />

          <label>
            Price per Night (₹)
            <input
              className="gs-input"
              type="number"
              name="price"
              min="0.01"
              max="99999999.99"
              step="0.01"
              value={form.price}
              onChange={updateField}
              required
              disabled={saving}
            />
          </label>

          <label>
            Availability

            <select
              className="gs-input"
              name="availability"
              value={form.availability}
              onChange={updateField}
              disabled={
                saving ||
                editingRoom?.availability === "Occupied"
              }
            >

              <option value="Available">
                Available
              </option>

              <option value="Maintenance">
                Maintenance
              </option>

              {editingRoom?.availability === "Occupied" && (
                <option value="Occupied">
                  Occupied
                </option>
              )}

            </select>

          </label>

          <p className="gs-room-form-note">
            Occupancy is managed through bookings.
            Cleaning status is managed through housekeeping.
          </p>

          <div className="gs-room-modal-actions">

            <button
              type="button"
              className="gs-button gs-button-secondary"
              onClick={closeModal}
              disabled={saving}
            >
              Cancel
            </button>

            <button
              type="submit"
              className="gs-button gs-button-primary"
              disabled={saving}
            >
              {saving
                ? "Saving..."
                : editingRoom
                  ? "Update Room"
                  : "Create Room"}
            </button>

          </div>

        </form>

      </dialog>

    </main>

  );
}
