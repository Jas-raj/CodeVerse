
import {
  BedDouble,
  Sparkles,
  Pencil,
  Trash2,
  Brush,
  ArrowUpRight,
} from "lucide-react";

import { Link } from "react-router-dom";

export const ROOM_IMAGES = {
  Single: "/images/single-room.jpg",
  Double: "/images/double-room.jpg",
  Deluxe: "/images/deluxe-room.jpg",
  Suite: "/images/suite-room.jpg",
};

export function formatRoomPrice(price) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(price));
}

export default function RoomCard({
  room,
  canManage,
  canHousekeeping,
  onEdit,
  onDelete,
}) {
  const isOccupied = room.availability === "Occupied";

  const isClean = room.cleaning_status === "Clean";

  const image =
    ROOM_IMAGES[room.room_type] ||
    ROOM_IMAGES.Deluxe;

  return (
    <article className="gs-room-card gs-fade-in">

      <div className="gs-room-image-wrapper">

        <img
          src={image}
          alt={`Representative ${room.room_type} room`}
          className="gs-room-image"
          loading="lazy"
          onError={(event) => {
            event.currentTarget.style.visibility = "hidden";
          }}
        />

        <span
          className={`gs-room-status gs-room-status-${room.availability.toLowerCase()}`}
        >
          <span className="gs-room-status-dot" />
          {room.availability}
        </span>

        <span className="gs-room-type-label">
          {room.room_type}
        </span>

      </div>

      <div className="gs-room-card-content">

        <div className="gs-room-card-heading">

          <div>
            <h3>Room {room.room_number}</h3>

            <p>
              <BedDouble size={15} />
              {room.room_type} Room
            </p>
          </div>

        </div>

        <div className="gs-room-price">
          <strong>{formatRoomPrice(room.price)}</strong>
          <span>/ night</span>
        </div>

        <div className="gs-room-card-footer">

          <span
            className={`gs-room-cleaning ${
              isClean ? "gs-room-clean" : "gs-room-dirty"
            }`}
          >
            {isClean ? (
              <Sparkles size={16} />
            ) : (
              <Brush size={16} />
            )}

            {room.cleaning_status}
          </span>

          {canManage && (
            <div className="gs-room-actions">

              <button
                type="button"
                className="gs-room-icon-button"
                title="Edit room"
                aria-label={`Edit room ${room.room_number}`}
                onClick={() => onEdit(room)}
              >
                <Pencil size={17} />
              </button>

              {!isOccupied && (
                <button
                  type="button"
                  className="gs-room-icon-button gs-room-delete"
                  title="Delete room"
                  aria-label={`Delete room ${room.room_number}`}
                  onClick={() => onDelete(room)}
                >
                  <Trash2 size={17} />
                </button>
              )}

            </div>
          )}

        </div>

        {canHousekeeping &&
          !isClean &&
          room.availability === "Available" && (

            <Link
              to="/housekeeping"
              className="gs-room-housekeeping-link"
            >
              <Brush size={15} />
              Manage Cleaning
              <ArrowUpRight size={15} />
            </Link>

          )}

      </div>

    </article>
  );
}
