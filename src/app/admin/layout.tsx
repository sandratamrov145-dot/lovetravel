import "../globals.css";

// Admin area has its own root layout. Each admin chooses he or ru for the interface (step 2).
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="he" dir="rtl">
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
