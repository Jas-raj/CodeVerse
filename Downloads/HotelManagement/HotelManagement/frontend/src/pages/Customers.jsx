
import {
  useState,
  useEffect,
  useMemo,
  useRef,
  useCallback,
} from "react";

import {
  Plus,
  Search,
  Pencil,
  Trash2,
  Eye,
  Users,
  MapPin,
  Globe,
  RefreshCw,
  LayoutGrid,
  List,
  UserPlus,
  X,
} from "lucide-react";

import api from "../api/axios";
import Modal from "../components/Modal";
import StatCard from "../components/StatCard";

import CustomerCard, {
  getInitials,
  formatCustomerDate,
} from "../components/CustomerCard";

import "../styles/theme.css";
import "../styles/management.css";
import "../styles/dashboard.css";
import "../styles/customers.css";

const initialForm = {
  name: "",
  gender: "Male",
  email: "",
  phone: "",
  country: "India",
  address: "",
  id_type: "Aadhaar",
  id_number: "",
};

const genders = ["Male", "Female", "Other"];

const idTypes = [
  "Aadhaar",
  "Passport",
  "Driving License",
  "Other",
];

const normalize = (value) =>
  String(value ?? "").trim().toLowerCase();

function getErrorMessage(error, fallback) {
  const data = error.response?.data;

  if (typeof data === "string") {
    return data;
  }

  if (data && typeof data === "object") {
    return Object.entries(data)
      .map(([field, messages]) =>
        `${field}: ${
          Array.isArray(messages)
            ? messages.join(" ")
            : typeof messages === "object"
            ? JSON.stringify(messages)
            : String(messages)
        }`
      )
      .join(" | ");
  }

  return fallback;
}

async function fetchAllCustomers(signal) {
  let url = "customers/";
  const records = new Map();
  const visited = new Set();

  while (url) {
    if (visited.has(url)) {
      throw new Error("Repeated pagination URL.");
    }

    visited.add(url);

    const { data } = await api.get(url, { signal });

    const results = Array.isArray(data)
      ? data
      : data.results || [];

    results.forEach((customer) => {
      records.set(customer.id, customer);
    });

    url = Array.isArray(data) ? null : data.next;
  }

  return [...records.values()];
}

export default function Customers() {
  const [customers, setCustomers] = useState([]);

  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [formError, setFormError] = useState("");

  const [search, setSearch] = useState("");
  const [gender, setGender] = useState("");
  const [country, setCountry] = useState("");
  const [idType, setIdType] = useState("");

  const [showModal, setShowModal] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [viewCustomer, setViewCustomer] = useState(null);

  const [form, setForm] = useState({ ...initialForm });

  const controllerRef = useRef(null);

  const [viewMode, setViewMode] = useState(() => {
    try {
      return localStorage.getItem("grandstay-customer-view") === "table"
        ? "table"
        : "grid";
    } catch {
      return "grid";
    }
  });

  // ==========================================
  // LOAD CUSTOMERS
  // ==========================================

  const loadCustomers = useCallback(async () => {
    controllerRef.current?.abort();

    const controller = new AbortController();

    controllerRef.current = controller;

    setLoading(true);
    setError("");

    try {
      const records = await fetchAllCustomers(
        controller.signal
      );

      if (!controller.signal.aborted) {
        setCustomers(records);
        setLoaded(true);
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(
          getErrorMessage(err, "Unable to load customers.")
        );
      }
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    loadCustomers();

    return () => {
      controllerRef.current?.abort();
    };
  }, [loadCustomers]);

  useEffect(() => {
    try {
      localStorage.setItem(
        "grandstay-customer-view",
        viewMode
      );
    } catch {
      // Storage may be unavailable.
    }
  }, [viewMode]);

  // ==========================================
  // CUSTOMER STATISTICS
  // ==========================================

  const stats = useMemo(() => {
    const now = new Date();

    const domestic = customers.filter(
      (customer) =>
        normalize(customer.country) === "india"
    ).length;

    const international = customers.filter(
      (customer) =>
        normalize(customer.country) &&
        normalize(customer.country) !== "india"
    ).length;

    const newThisMonth = customers.filter((customer) => {
      if (!customer.created_at) return false;

      const date = new Date(customer.created_at);

      return (
        date.getMonth() === now.getMonth() &&
        date.getFullYear() === now.getFullYear()
      );
    }).length;

    return {
      total: customers.length,
      domestic,
      international,
      newThisMonth,
    };
  }, [customers]);

  const countries = useMemo(() => {
    const uniqueCountries = new Map();

    customers.forEach((customer) => {
      const name = String(customer.country || "").trim();

      if (name && !uniqueCountries.has(normalize(name))) {
        uniqueCountries.set(normalize(name), name);
      }
    });

    return [...uniqueCountries.values()].sort(
      (a, b) => a.localeCompare(b)
    );
  }, [customers]);

  // ==========================================
  // SEARCH AND FILTERS
  // ==========================================

  const filteredCustomers = useMemo(() => {
    const query = normalize(search);

    return customers.filter((customer) => {
      const matchesSearch =
        !query ||
        [
          customer.name,
          customer.email,
          customer.phone,
          customer.id,
          customer.id_number,
        ].some((value) =>
          normalize(value).includes(query)
        );

      const matchesGender =
        !gender || customer.gender === gender;

      const matchesCountry =
        !country ||
        normalize(customer.country) === normalize(country);

      const matchesIdType =
        !idType || customer.id_type === idType;

      return (
        matchesSearch &&
        matchesGender &&
        matchesCountry &&
        matchesIdType
      );
    });
  }, [customers, search, gender, country, idType]);

  function resetFilters() {
    setSearch("");
    setGender("");
    setCountry("");
    setIdType("");
  }

  // ==========================================
  // MODAL MANAGEMENT
  // ==========================================

  function openAddModal() {
    setEditingCustomer(null);
    setForm({ ...initialForm });
    setFormError("");
    setSuccess("");
    setShowModal(true);
  }

  function openEditModal(customer) {
    setEditingCustomer(customer);

    setForm({
      name: customer.name || "",
      gender: customer.gender || "Male",
      email: customer.email || "",
      phone: customer.phone || "",
      country: customer.country || "",
      address: customer.address || "",
      id_type: customer.id_type || "Other",
      id_number: customer.id_number || "",
    });

    setFormError("");
    setSuccess("");
    setViewCustomer(null);
    setShowModal(true);
  }

  function closeModal() {
    if (saving) return;

    setShowModal(false);
    setEditingCustomer(null);
    setFormError("");
  }

  function handleChange(event) {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  // ==========================================
  // CREATE / UPDATE CUSTOMER
  // ==========================================

  async function handleSubmit(event) {
    event.preventDefault();

    if (saving) return;

    setSaving(true);
    setFormError("");
    setSuccess("");

    try {
      const payload = Object.fromEntries(
        Object.entries(form).map(([key, value]) => [
          key,
          typeof value === "string" ? value.trim() : value,
        ])
      );

      if (
        !payload.name ||
        !payload.phone ||
        !payload.country ||
        !payload.id_number
      ) {
        throw new Error("Complete all required fields.");
      }

      if (editingCustomer) {
        await api.put(
          `customers/${editingCustomer.id}/`,
          payload
        );

        setSuccess("Customer updated successfully.");
      } else {
        await api.post("customers/", payload);

        setSuccess("Customer registered successfully.");
      }

      setShowModal(false);
      setEditingCustomer(null);
      setForm({ ...initialForm });

      await loadCustomers();
    } catch (err) {
      setFormError(
        getErrorMessage(
          err,
          err.response
            ? "Unable to save customer."
            : err.message || "Unable to save customer."
        )
      );
    } finally {
      setSaving(false);
    }
  }

  // ==========================================
  // DELETE CUSTOMER
  // ==========================================

  async function handleDelete(customer) {
    if (saving) return;

    const confirmed = window.confirm(
      `Are you sure you want to delete ${customer.name}?`
    );

    if (!confirmed) return;

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      await api.delete(`customers/${customer.id}/`);

      setSuccess("Customer deleted successfully.");

      await loadCustomers();
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          "Unable to delete customer. The record may be linked to an existing booking."
        )
      );
    } finally {
      setSaving(false);
    }
  }

  // ==========================================
  // RENDER
  // ==========================================

  return (
    <div className="gs-customers-page">

      {/* Page header */}

      <div className="gs-customers-header">

        <div>
          <span className="gs-customers-eyebrow">
            GRANDSTAY · GUEST MANAGEMENT
          </span>

          <h1>Guest Directory</h1>

          <p>
            Manage hotel guests and customer information.
          </p>
        </div>

        <button
          className="gs-customer-primary"
          onClick={openAddModal}
          disabled={saving}
        >
          <Plus size={18} />
          Add Customer
        </button>

      </div>

      {/* Statistics */}

      <div className="gs-customers-stat-grid">

        {[
          ["Total Customers", stats.total, Users, "gold"],
          ["Domestic Guests", stats.domestic, MapPin, "green"],
          ["International Guests", stats.international, Globe, "blue"],
          ["New This Month", stats.newThisMonth, UserPlus, "gold"],
        ].map(([title, value, icon, color], index) => (
          <StatCard
            key={title}
            title={title}
            value={loaded ? value : "—"}
            icon={icon}
            color={color}
            delay={index * 0.05}
          />
        ))}

      </div>

      {/* Notifications */}

      {success && (
        <div
          className="gs-customer-message success"
          role="status"
        >
          <span>{success}</span>

          <button
            aria-label="Dismiss notification"
            onClick={() => setSuccess("")}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {error && (
        <div
          className="gs-customer-message error"
          role="alert"
        >
          <span>{error}</span>

          <button
            aria-label="Dismiss error"
            onClick={() => setError("")}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Search and filters */}

      <div className="gs-customers-toolbar">

        <div className="gs-customers-search">
          <Search size={18} />

          <input
            type="search"
            aria-label="Search customers"
            placeholder="Search name, phone, email or ID..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        <select
          aria-label="Filter by gender"
          value={gender}
          onChange={(event) => setGender(event.target.value)}
        >
          <option value="">All Genders</option>

          {genders.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>

        <select
          aria-label="Filter by country"
          value={country}
          onChange={(event) => setCountry(event.target.value)}
        >
          <option value="">All Countries</option>

          {countries.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>

        <select
          aria-label="Filter by ID type"
          value={idType}
          onChange={(event) => setIdType(event.target.value)}
        >
          <option value="">All ID Types</option>

          {idTypes.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>

        <button
          className="gs-customer-secondary"
          onClick={resetFilters}
        >
          Reset
        </button>

        <button
          className="gs-customer-icon-button"
          title="Refresh customers"
          aria-label="Refresh customers"
          disabled={loading || saving}
          onClick={loadCustomers}
        >
          <RefreshCw size={17} />
        </button>

        <div className="gs-customer-view-toggle">

          <button
            className={viewMode === "grid" ? "active" : ""}
            aria-label="Grid view"
            aria-pressed={viewMode === "grid"}
            onClick={() => setViewMode("grid")}
          >
            <LayoutGrid size={18} />
          </button>

          <button
            className={viewMode === "table" ? "active" : ""}
            aria-label="Table view"
            aria-pressed={viewMode === "table"}
            onClick={() => setViewMode("table")}
          >
            <List size={18} />
          </button>

        </div>

      </div>

      {/* Directory heading */}

      <div className="gs-customers-results-heading">

        <div>
          <h2>All Guests</h2>

          <p>
            {filteredCustomers.length} of {customers.length} customers
          </p>
        </div>

        <span>
          {countries.length} countries
        </span>

      </div>

      {/* Customer results */}

      {loading ? (
        <div className="gs-customers-empty">
          Loading customers...
        </div>
      ) : !loaded ? (
        <div className="gs-customers-empty">
          <h3>Unable to load customer records</h3>

          <button
            className="gs-customer-secondary"
            onClick={loadCustomers}
          >
            Try Again
          </button>
        </div>
      ) : filteredCustomers.length === 0 ? (
        <div className="gs-customers-empty">

          <Users size={40} />

          <h3>No customers found</h3>

          <p>
            Try changing the filters or register a new guest.
          </p>

          <button
            className="gs-customer-secondary"
            onClick={resetFilters}
          >
            Clear Filters
          </button>

        </div>
      ) : viewMode === "grid" ? (

        <div className="gs-customers-grid">

          {filteredCustomers.map((customer) => (
            <CustomerCard
              key={customer.id}
              customer={customer}
              onView={setViewCustomer}
              onEdit={openEditModal}
              onDelete={handleDelete}
              disabled={saving}
            />
          ))}

        </div>

      ) : (

        <div className="gs-customers-table-panel">

          <div className="gs-customers-table-wrapper">

            <table className="gs-customers-table">

              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Gender</th>
                  <th>Phone</th>
                  <th>Country</th>
                  <th>ID Type</th>
                  <th>Registered On</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>

                {filteredCustomers.map((customer) => (
                  <tr key={customer.id}>

                    <td>
                      <div className="gs-customer-profile">

                        <div className="gs-customer-avatar">
                          {getInitials(customer.name)}
                        </div>

                        <div className="gs-customer-card-name">
                          <strong>{customer.name}</strong>
                          <span>
                            {customer.email || "No email"}
                          </span>
                        </div>

                      </div>
                    </td>

                    <td>{customer.gender}</td>
                    <td>{customer.phone}</td>
                    <td>{customer.country}</td>
                    <td>{customer.id_type}</td>

                    <td>
                      {formatCustomerDate(customer.created_at)}
                    </td>

                    <td>
                      <div className="gs-customer-table-actions">

                        <button
                          className="gs-customer-icon-button"
                          title="View customer"
                          aria-label={`View ${customer.name}`}
                          onClick={() => setViewCustomer(customer)}
                        >
                          <Eye size={16} />
                        </button>

                        <button
                          className="gs-customer-icon-button"
                          title="Edit customer"
                          aria-label={`Edit ${customer.name}`}
                          disabled={saving}
                          onClick={() => openEditModal(customer)}
                        >
                          <Pencil size={16} />
                        </button>

                        <button
                          className="gs-customer-icon-button danger"
                          title="Delete customer"
                          aria-label={`Delete ${customer.name}`}
                          disabled={saving}
                          onClick={() => handleDelete(customer)}
                        >
                          <Trash2 size={16} />
                        </button>

                      </div>
                    </td>

                  </tr>
                ))}

              </tbody>
            </table>

          </div>

          <div className="gs-customers-table-footer">
            Showing {filteredCustomers.length} of{" "}
            {customers.length} customers
          </div>

        </div>

      )}

      {/* ======================================
          ADD / EDIT CUSTOMER MODAL
          ====================================== */}

      {showModal && (
        <Modal
          title={
            editingCustomer
              ? "Edit Customer"
              : "Register New Customer"
          }
          onClose={closeModal}
        >

          <form
            className="gs-customer-form"
            onSubmit={handleSubmit}
          >

            {formError && (
              <div
                className="gs-customer-message error"
                role="alert"
              >
                {formError}
              </div>
            )}

            <fieldset disabled={saving}>

              <h3>Personal Information</h3>

              <div className="gs-customer-form-grid">

                <label>
                  Full Name *
                  <input
                    name="name"
                    type="text"
                    value={form.name}
                    onChange={handleChange}
                    placeholder="Enter full name"
                    maxLength={100}
                    required
                  />
                </label>

                <label>
                  Gender
                  <select
                    name="gender"
                    value={form.gender}
                    onChange={handleChange}
                  >
                    {genders.map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>
                </label>

                <label>
                  Email Address
                  <input
                    name="email"
                    type="email"
                    value={form.email}
                    onChange={handleChange}
                    placeholder="customer@example.com"
                  />
                </label>

                <label>
                  Phone Number *
                  <input
                    name="phone"
                    type="tel"
                    value={form.phone}
                    onChange={handleChange}
                    placeholder="Enter phone number"
                    maxLength={20}
                    required
                  />
                </label>

                <label className="full-width">
                  Country *
                  <input
                    name="country"
                    value={form.country}
                    onChange={handleChange}
                    placeholder="Enter country"
                    maxLength={50}
                    required
                  />
                </label>

                <label className="full-width">
                  Address
                  <textarea
                    name="address"
                    value={form.address}
                    onChange={handleChange}
                    placeholder="Enter complete address"
                    rows={3}
                  />
                </label>

              </div>

              <h3>Identification Information</h3>

              <div className="gs-customer-form-grid">

                <label>
                  Identification Type
                  <select
                    name="id_type"
                    value={form.id_type}
                    onChange={handleChange}
                  >
                    {idTypes.map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>
                </label>

                <label>
                  Identification Number *
                  <input
                    name="id_number"
                    value={form.id_number}
                    onChange={handleChange}
                    placeholder="Enter ID number"
                    maxLength={50}
                    autoComplete="off"
                    required
                  />
                </label>

              </div>

            </fieldset>

            <div className="gs-customer-modal-actions">

              <button
                type="button"
                className="gs-customer-secondary"
                onClick={closeModal}
                disabled={saving}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="gs-customer-primary"
                disabled={saving}
              >
                {saving
                  ? "Saving..."
                  : editingCustomer
                  ? "Update Customer"
                  : "Register Customer"}
              </button>

            </div>

          </form>
        </Modal>
      )}

      {/* ======================================
          CUSTOMER PROFILE MODAL
          ====================================== */}

      {viewCustomer && (
        <Modal
          title="Guest Profile"
          onClose={() => setViewCustomer(null)}
        >

          <div className="gs-customer-detail-header">

            <div className="gs-customer-avatar extra-large">
              {getInitials(viewCustomer.name)}
            </div>

            <div>
              <h2>{viewCustomer.name}</h2>

              <p>
                Customer #{String(viewCustomer.id).padStart(4, "0")}
              </p>
            </div>

          </div>

          <div className="gs-customer-detail-grid">

            {[
              ["Full Name", viewCustomer.name],
              ["Gender", viewCustomer.gender],
              ["Email", viewCustomer.email],
              ["Phone", viewCustomer.phone],
              ["Country", viewCustomer.country],
              ["ID Type", viewCustomer.id_type],
              [
                "ID Number",
                viewCustomer.id_number
                  ? `••••${String(viewCustomer.id_number).slice(-4)}`
                  : "Not provided",
              ],
              [
                "Registered On",
                formatCustomerDate(viewCustomer.created_at),
              ],
              ["Address", viewCustomer.address],
            ].map(([label, value]) => (
              <div
                key={label}
                className={`gs-customer-detail-item ${
                  label === "Address" ? "full-width" : ""
                }`}
              >
                <span>{label}</span>
                <strong>{value || "Not provided"}</strong>
              </div>
            ))}

          </div>

          <div className="gs-customer-modal-actions">

            <button
              className="gs-customer-secondary"
              onClick={() => setViewCustomer(null)}
            >
              Close
            </button>

            <button
              className="gs-customer-primary"
              disabled={saving}
              onClick={() => openEditModal(viewCustomer)}
            >
              <Pencil size={16} />
              Edit Customer
            </button>

          </div>

        </Modal>
      )}

    </div>
  );
}
