import type { Metadata } from "next";
import PracticeView from "@/components/PracticeView";

export const metadata: Metadata = { title: "Ear practice: Hearboard" };

export default function Page() {
  return <PracticeView />;
}
