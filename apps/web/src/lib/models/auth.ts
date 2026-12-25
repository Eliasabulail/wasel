import type { SessionUser } from "@wasel/shared";

export interface LoginResult {
  token: string; user: SessionUser;
}

export interface ChangePasswordInput {
  currentPassword: string; newPassword: string; confirmPassword: string;
}
