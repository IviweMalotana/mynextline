export const metadata = {
  title: "Calls",
};

export default function CallsPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
          Calls
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          Calls are private to your workspace.
        </p>
      </header>

      <section
        aria-label="Calls"
        className="mt-8 rounded-lg border border-dashed border-zinc-200 p-8 text-center"
      >
        <p className="text-sm text-zinc-500">No calls yet.</p>
      </section>
    </main>
  );
}
