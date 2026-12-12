
import {
  Phone,
  Mail,
  Globe,
  IdCard,
  CalendarDays,
  Eye,
  Pencil,
  Trash2,
} from "lucide-react";

export function getInitials(name) {
  return (name || "Guest")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0] || "")
    .join("")
    .toUpperCase();
}

export function formatCustomerDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString("en-IN");
}

export default function CustomerCard({
  customer,
  onView,
  onEdit,
  onDelete,
  disabled = false,
}) {
  return (
    <article className="gs-customer-card">
      <div className="gs-customer-card-header">

        <div className="gs-customer-avatar large">
          {getInitials(customer.name)}
        </div>

        <div className="gs-customer-card-name">
          <h3>{customer.name}</h3>
          <span>
            Guest #{String(customer.id).padStart(4, "0")}
          </span>
        </div>

      </div>

      <div className="gs-customer-tags">

        <span className="gs-customer-tag">
          {customer.gender}
        </span>

        <span className="gs-customer-tag gold">
          {customer.country?.trim().toLowerCase() === "india"
            ? "Domestic Guest"
            : "International Guest"}
        </span>

      </div>

      <div className="gs-customer-contact">

        {[
          [Phone, customer.phone || "Not provided"],
          [Mail, customer.email || "No email"],
          [Globe, customer.country || "Not provided"],
          [IdCard, customer.id_type || "Not provided"],
          [
            CalendarDays,
            `Registered ${formatCustomerDate(customer.created_at)}`,
          ],
        ].map(([Icon, value], index) => (
          <div className="gs-customer-contact-row" key={index}>
            <Icon size={16} />
            <span>{value}</span>
          </div>
        ))}

      </div>

      <div className="gs-customer-card-actions">

        <button
          type="button"
          className="gs-customer-view"
          onClick={() => onView(customer)}
          disabled={disabled}
        >
          <Eye size={16} />
          View Profile
        </button>

        <button
          type="button"
          className="gs-customer-icon-button"
          title="Edit customer"
          aria-label={`Edit ${customer.name}`}
          onClick={() => onEdit(customer)}
          disabled={disabled}
        >
          <Pencil size={16} />
        </button>

        <button
          type="button"
          className="gs-customer-icon-button danger"
          title="Delete customer"
          aria-label={`Delete ${customer.name}`}
          onClick={() => onDelete(customer)}
          disabled={disabled}
        >
          <Trash2 size={16} />
        </button>

      </div>
    </article>
  );
}
