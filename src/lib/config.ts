export const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL || "http://127.0.0.1:3001";

export const API = {
  login: `/api/auth/login`,
  me: `/api/auth/me`,
  inviteComplete: `/api/auth/invite/complete`,
  users: `/api/admin/users`,
  usersCreate: `/api/admin/users/create`,
  usersRegenerateInvite: `/api/admin/users/regenerate-invite`,
  usersResetPassword: `/api/admin/users/reset-password`,
  usersDelete: `/api/admin/users/delete`,
  health: `/api/health`,
  adminConsole: `/api/admin/console`,
};
