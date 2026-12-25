import type { Metadata } from "next";
import TeachersView from "@/components/TeachersView";

export const metadata: Metadata = { title: "For teachers: Hearboard" };

export default function Page() {
  return <TeachersView />;
}
