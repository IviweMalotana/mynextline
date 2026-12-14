import { ResetForm } from "@/components/ResetForm";

export const metadata = { title: "Choose a new password · whatsmynextline" };

export default async function ResetPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  return <ResetForm token={token ?? ""} />;
}
