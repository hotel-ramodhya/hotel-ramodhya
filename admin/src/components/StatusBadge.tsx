import type {
  AvailabilityStatus,
  BookingStayStatus,
  EnquiryStatus,
} from "@/lib/types";

export function BookingStatusBadge({
  stayStatus,
}: {
  stayStatus: BookingStayStatus;
}) {
  const labels: Record<BookingStayStatus, string> = {
    upcoming: "Upcoming",
    in_home: "In Home",
    departured: "Departured",
    cancelled: "Cancelled",
  };
  return (
    <span className={`badge badge--${stayStatus}`}>
      {labels[stayStatus] || "Upcoming"}
    </span>
  );
}

export function EnquiryStatusBadge({ status }: { status: EnquiryStatus }) {
  const labels: Record<EnquiryStatus, string> = {
    new: "New",
    contacted: "Contacted",
    confirmed: "Confirmed",
    closed: "Closed",
  };
  return <span className={`badge badge--${status}`}>{labels[status]}</span>;
}

export function AvailabilityStatusBadge({
  status,
  available,
}: {
  status: AvailabilityStatus;
  available: number;
}) {
  if (status === "sold_out") {
    return <span className="badge badge--sold_out">Sold Out</span>;
  }
  if (status === "limited") {
    return <span className="badge badge--limited">1 Left</span>;
  }
  return (
    <span className="badge badge--available">{available} Available</span>
  );
}

export function RoomVisibilityBadge({ isPublished }: { isPublished: boolean }) {
  return (
    <span className={`badge ${isPublished ? "badge--published" : "badge--hidden"}`}>
      {isPublished ? "Published" : "Hidden"}
    </span>
  );
}
