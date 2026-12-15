import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Trung tâm điều hành",
};

export default function V5Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
