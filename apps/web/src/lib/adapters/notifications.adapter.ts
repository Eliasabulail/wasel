import { http } from "../http.ts";
import type { NotificationItem } from "../models/notification.ts";

export const listNotifications = (token: string | null) =>
  http<NotificationItem[]>("/v1/notifications", token);
