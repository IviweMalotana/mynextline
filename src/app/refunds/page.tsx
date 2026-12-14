import { redirect } from "next/navigation";

/** Nothing is sold any more, so there is nothing to refund. */
export default function RefundsPage() {
  redirect("/terms");
}
