import { notFound } from "next/navigation";
import { adminContext } from "@/lib/admin/context";
import { getTripForEdit } from "@/lib/admin/store";
import TripTabs from "./TripTabs";

export default async function TripAdminLayout({ children, params }: LayoutProps<"/admin/trips/[id]">) {
  const { t } = await adminContext();
  const { id } = await params;
  const data = /^[0-9a-f-]{36}$/.test(id) ? await getTripForEdit(id) : null;
  if (!data) notFound();
  const title = data.working?.source.title || data.trip.slug;

  return (
    <div>
      <h1 className="mb-1 text-3xl font-semibold" lang="ru" dir="auto">
        {title}
      </h1>
      <p className="mb-4 text-xs text-ink/60" dir="ltr">
        /{data.trip.slug}
      </p>
      <TripTabs
        base={`/admin/trips/${id}`}
        labels={[t.tabs.content, t.tabs.departures, t.tabs.catalog, t.tabs.translate, t.tabs.preview]}
      />
      <div className="mt-6">{children}</div>
    </div>
  );
}
