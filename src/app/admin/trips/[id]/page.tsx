import { adminContext } from "@/lib/admin/context";
import { getTripForEdit, listHotelOptions } from "@/lib/admin/store";
import { emptyTripDoc } from "@/lib/content/tripDoc";
import TripEditor from "./TripEditor";

export default async function TripContentPage({ params }: PageProps<"/admin/trips/[id]">) {
  const { admin } = await adminContext();
  const { id } = await params;
  const data = (await getTripForEdit(id))!; // the layout already returned 404 for unknown trips
  const { departures: _omit, ...doc } = data.working?.source ?? emptyTripDoc();
  void _omit;
  return (
    <TripEditor
      locale={admin.uiLocale}
      tripId={id}
      hotels={await listHotelOptions()}
      initial={{ slug: data.trip.slug, status: data.trip.status, published: data.trip.published_release_id !== null, doc }}
    />
  );
}
