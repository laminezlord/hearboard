import type { Metadata } from "next";
import LessonsView from "@/components/LessonsView";

export const metadata: Metadata = { title: "Lessons: Hearboard" };

export default function Page() {
  return <LessonsView />;
}
