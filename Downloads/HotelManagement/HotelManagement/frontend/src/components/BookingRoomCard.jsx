
import {
  BedDouble,
  CheckCircle,
  Circle,
} from "lucide-react";

import {
  ROOM_IMAGES,
  formatRoomPrice,
} from "./RoomCard";

import "../styles/bookings.css";

export default function BookingRoomCard({
  room,
  selected = false,
  onSelect,
  nights = 1,
  disabled = false,
}) {
  const image =
    ROOM_IMAGES[room.room_type] ||
    ROOM_IMAGES.Deluxe;

  const total =
    Number(room.price) * Number(nights);

  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={selected}
      className={`gs-booking-room-card ${
        selected ? "gs-booking-room-selected" : ""
      }`}
      onClick={() => onSelect(room)}
    >
      <div className="gs-booking-room-image">

        <img
          src={image}
          alt={`Representative ${room.room_type} room`}
          loading="lazy"
          onError={event => {
            event.currentTarget.style.visibility =
              "hidden";
          }}
        />

        <span className="gs-booking-room-check">
          {selected ? (
            <CheckCircle size={23} />
          ) : (
            <Circle size={23} />
          )}
        </span>

      </div>

      <div className="gs-booking-room-content">

        <h3>Room {room.room_number}</h3>

        <p>
          <BedDouble size={15} />
          {room.room_type} Room
        </p>

        <div className="gs-booking-room-price">
          <strong>
            {formatRoomPrice(room.price)}
          </strong>
          <span>/ night</span>
        </div>

        <div className="gs-booking-room-total">
          <span>
            Estimated total · {nights}{" "}
            {Number(nights) === 1 ? "night" : "nights"}
          </span>

          <strong>
            {formatRoomPrice(total)}
          </strong>
        </div>

      </div>

    </button>
  );
}
