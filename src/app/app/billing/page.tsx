import { redirect } from "next/navigation";

/** The product is free; there is no billing surface to show. */
export default function BillingPage() {
  redirect("/app");
}
