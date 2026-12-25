import { httpPost } from "../http.ts";
import type { ChangePasswordInput, LoginResult } from "../models/auth.ts";

export const login = (email: string, password: string) =>
  httpPost<LoginResult>("/v1/auth/login", null, { email: email.trim(), password });

export const changePassword = (token: string | null, input: ChangePasswordInput) =>
  httpPost("/v1/auth/change-password", token, input);
