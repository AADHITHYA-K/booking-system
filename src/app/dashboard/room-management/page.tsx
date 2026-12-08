import { redirect } from "next/navigation";

export default function RoomManagementRedirectPage() {
  redirect("/dashboard/rooms");
}
