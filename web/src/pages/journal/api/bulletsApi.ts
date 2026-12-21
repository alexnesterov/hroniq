import { request } from "@/shared/api";
import type { Bullet, BulletDayGroup, BulletLog, CreateBulletRequest } from "../model/bullet";

const byScheduledAt = (a: Bullet, b: Bullet) =>
  new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime();

export async function listBullets(): Promise<BulletLog> {
  const bullets = await request<Bullet[]>("/bullets");

  // Group bullets by the date the entry is scheduled for. This is a date-only
  // value from the API, so it must not be reconstructed from createdAt/timezone.
  // Bullets without a date belong to the backlog (future log).
  const dayGroups = new Map<string, Bullet[]>();
  const backlog: Bullet[] = [];
  for (const bullet of bullets) {
    const dayKey = bullet.scheduledDate;
    if (dayKey == null) {
      backlog.push(bullet);
      continue;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dayKey)) continue;

    if (!dayGroups.has(dayKey)) {
      dayGroups.set(dayKey, []);
    }
    dayGroups.get(dayKey)!.push(bullet);
  }

  // Sort days descending (newest first)
  const sortedDays = Array.from(dayGroups.keys()).sort((a, b) => b.localeCompare(a));

  // Sort bullets within each scheduled day by scheduled time ascending.
  const days: BulletDayGroup[] = sortedDays.map((day) => ({
    day,
    bullets: dayGroups.get(day)!.sort(byScheduledAt),
  }));

  return { days, backlog: backlog.sort(byScheduledAt) };
}

export async function createBullet(req: CreateBulletRequest): Promise<Bullet> {
  return request<Bullet>("/bullets", {
    method: "POST",
    body: JSON.stringify(req),
  });
}

export async function markBulletDone(id: string): Promise<Bullet> {
  return request<Bullet>(`/bullets/${id}/complete`, {
    method: "POST",
  });
}

export async function migrateBullet(id: string): Promise<Bullet> {
  return request<Bullet>(`/bullets/${id}/migrate`, {
    method: "POST",
  });
}

export async function cancelBullet(id: string): Promise<Bullet> {
  return request<Bullet>(`/bullets/${id}/cancel`, {
    method: "POST",
  });
}

export async function deleteBullet(id: string): Promise<void> {
  await request<unknown>(`/bullets/${id}`, {
    method: "DELETE",
  });
}

export async function restoreBullet(id: string): Promise<Bullet> {
  return request<Bullet>(`/bullets/${id}/restore`, {
    method: "POST",
  });
}
