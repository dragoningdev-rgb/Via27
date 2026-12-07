import type { Metadata } from "next";

import { BookingsClient } from "@/components/bookings/BookingsClient";

export const metadata: Metadata = {
  title: "예매 캘린더",
};

export default function BookingsPage() {
  return <BookingsClient />;
}
