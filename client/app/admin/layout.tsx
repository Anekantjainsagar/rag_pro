import Sidebar from "./_components/Sidebar";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-1 min-h-0">
      <Sidebar />
      <main className="flex-1 min-w-0 overflow-auto p-6">{children}</main>
    </div>
  );
}
