"use server";

// Server actions for the catalog structure. Every action checks the admin session and
// validates its input; changes are live, so public pages are refreshed afterwards.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin/auth";
import * as cat from "@/lib/admin/catalogStore";
import { ValidationError } from "@/lib/admin/store";

const uuid = z.string().uuid();
const optUuid = z.preprocess((v) => (v === "" || v == null ? null : v), uuid.nullable());
const name = z.string().trim().min(1).max(120);
const localized = (f: FormData, prefix = "name") =>
  z.object({ en: name, ru: name, he: name }).parse({ en: f.get(`${prefix}_en`), ru: f.get(`${prefix}_ru`), he: f.get(`${prefix}_he`) });
const delta = (f: FormData) => (f.get("dir") === "up" ? -1 : 1) as -1 | 1;

const refresh = () => {
  revalidatePath("/", "layout"); // public pages and menus
  revalidatePath("/admin", "layout");
};

/** Run, refresh, and go back with ?msg=saved or ?error=<code>. */
async function run(back: string, fn: () => Promise<void>) {
  await requireAdmin();
  let error: string | null = null;
  try {
    await fn();
  } catch (err) {
    if (err instanceof ValidationError) error = err.message;
    else if (err instanceof z.ZodError) error = "invalid";
    else throw err;
  }
  refresh();
  const sep = back.includes("?") ? "&" : "?";
  redirect(`${back}${sep}${error ? `error=${error}` : "msg=saved"}`);
}

// ───────── categories ─────────

export async function createCategoryAction(f: FormData) {
  await run("/admin/categories", () =>
    cat.createCategory({
      slug: String(f.get("slug") ?? "").trim().toLowerCase(),
      name: localized(f),
      parentId: optUuid.parse(f.get("parentId")),
    }),
  );
}

export async function updateCategoryAction(f: FormData) {
  const id = uuid.parse(f.get("id"));
  await run(`/admin/categories/${id}`, () =>
    cat.updateCategory(id, { name: localized(f), visible: f.get("visible") === "on", parentId: optUuid.parse(f.get("parentId")) }),
  );
}

export async function moveCategoryAction(f: FormData) {
  await run("/admin/categories", () => cat.moveCategory(uuid.parse(f.get("id")), delta(f)));
}

export async function deleteCategoryAction(f: FormData) {
  const id = uuid.parse(f.get("id"));
  await requireAdmin();
  try {
    await cat.deleteCategory(id);
  } catch (err) {
    if (err instanceof ValidationError) redirect(`/admin/categories/${id}?error=${err.message}`);
    throw err;
  }
  refresh();
  redirect("/admin/categories?msg=deleted");
}

export async function categoryTripAction(f: FormData) {
  const categoryId = uuid.parse(f.get("categoryId"));
  const tripId = uuid.parse(f.get("tripId"));
  const op = z.enum(["add", "remove", "pin", "unpin", "up", "down"]).parse(f.get("op"));
  await run(`/admin/categories/${categoryId}`, async () => {
    if (op === "add") await cat.addTripToCategory(categoryId, tripId);
    else if (op === "remove") await cat.removeTripFromCategory(categoryId, tripId);
    else if (op === "pin" || op === "unpin") await cat.setTripPinned(categoryId, tripId, op === "pin");
    else await cat.moveTripInCategory(categoryId, tripId, op === "up" ? -1 : 1);
  });
}

export async function setTripCatalogAction(f: FormData) {
  const tripId = uuid.parse(f.get("tripId"));
  await run(`/admin/trips/${tripId}/catalog`, () =>
    cat.setTripCatalog(tripId, z.array(uuid).parse(f.getAll("categoryIds")), z.array(uuid).parse(f.getAll("destinationIds"))),
  );
}

// ───────── destinations ─────────

const list = (v: FormDataEntryValue | null) =>
  String(v ?? "")
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 50);
const coord = (v: FormDataEntryValue | null, max: number) =>
  z.preprocess((x) => (x === "" || x == null ? null : Number(x)), z.number().min(-max).max(max).nullable()).parse(v);

export async function saveDestinationAction(f: FormData) {
  const id = optUuid.parse(f.get("id"));
  await run("/admin/destinations", () =>
    cat.saveDestination(id, {
      name: localized(f),
      kind: z.enum(["country", "region", "city"]).parse(f.get("kind")),
      parentId: optUuid.parse(f.get("parentId")),
      aliases: list(f.get("aliases")),
      keywords: list(f.get("keywords")),
      lat: coord(f.get("lat"), 90),
      lng: coord(f.get("lng"), 180),
    }),
  );
}

export async function deleteDestinationAction(f: FormData) {
  await run("/admin/destinations", () => cat.deleteDestination(uuid.parse(f.get("id"))));
}

// ───────── search settings ─────────

const optInt = (v: FormDataEntryValue | null, max: number) =>
  z.preprocess((x) => (x === "" || x == null ? null : Number(x)), z.number().int().min(0).max(max).nullable()).parse(v);

export async function saveSearchSettingsAction(f: FormData) {
  await run("/admin/settings", () => cat.saveSearchThresholds(optInt(f.get("maxDistanceKm"), 20000), optInt(f.get("maxWeekShift"), 52)));
}

export async function saveRateAction(f: FormData) {
  await run("/admin/settings", () =>
    cat.saveExchangeRate(z.enum(["USD", "EUR"]).parse(f.get("currency")), z.coerce.number().positive().max(1000).parse(f.get("toIls"))),
  );
}

export async function suggestionAction(f: FormData) {
  const op = z.enum(["add", "remove", "up", "down"]).parse(f.get("op"));
  await run("/admin/settings", async () => {
    if (op === "add") {
      await cat.addSuggestion(z.enum(["search_destinations", "search_trips"]).parse(f.get("area")), uuid.parse(f.get("refId")));
    } else if (op === "remove") await cat.removeSuggestion(uuid.parse(f.get("id")));
    else await cat.moveSuggestion(uuid.parse(f.get("id")), op === "up" ? -1 : 1);
  });
}
