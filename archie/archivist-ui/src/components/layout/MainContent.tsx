export default function MainContent({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex-1 overflow-y-auto bg-slate-100">
      <div className="mx-auto max-w-6xl p-6">{children}</div>
    </main>
  );
}
