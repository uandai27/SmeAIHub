"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireApsarasOperations } from "@/lib/server/apsaras-operations";
import { portalFetch } from "@/lib/server/client-portal";
const path = "/operations/apsaras/desk";
export async function saveStay(data: FormData) {
  const { user, membership } = await requireApsarasOperations();
  if (membership.role === "viewer") redirect(path);
  const field = (key: string) => String(data.get(key) ?? "").trim();
  const from = /^\d{4}-\d\d-\d\d$/.test(field("from")) ? field("from") : "";
  let notice = "error";
  try {
    notice = await portalFetch<string>(
      "rest/v1/rpc/apsaras_write_stay",
      user.token,
      {
        ref: field("id") || null,
        expected: field("revision") || null,
        room_slot: field("slot"),
        guest_name: field("guest"),
        source_name: field("channel"),
        starts: field("arrival"),
        ends: field("departure"),
        amount: field("total"),
        received: field("paid"),
        next_status: field("status"),
      },
    );
  } catch {
    notice = "error";
  }
  revalidatePath(path);
  redirect(path + "?from=" + from + "&notice=" + encodeURIComponent(notice));
}
