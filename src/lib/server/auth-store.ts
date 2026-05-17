import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { addServerLog } from "./log-store";

type Role = "admin" | "viewer";

interface User {
  id: string;
  username: string;
  role: Role;
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
  invitedBy?: string;
}

interface Session {
  token: string;
  username: string;
  role: Role;
  expiresAt: number;
}

interface Invite {
  userId: string;
  expiresAt: number;
}

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7;
const INVITE_TTL_MS = 1000 * 60 * 30;

const dataDir = path.join(process.cwd(), "data");
const usersFile = path.join(dataDir, "users.json");
const sessions = new Map<string, Session>();
const invites = new Map<string, Invite>();

function ensureData() {
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
  if (!fs.existsSync(usersFile)) fs.writeFileSync(usersFile, "[]", "utf8");
}

function readUsers(): User[] {
  ensureData();
  try {
    return JSON.parse(fs.readFileSync(usersFile, "utf8")) as User[];
  } catch {
    return [];
  }
}

function writeUsers(users: User[]) {
  ensureData();
  fs.writeFileSync(usersFile, JSON.stringify(users, null, 2), "utf8");
}

function randomToken(size = 24) {
  return crypto.randomBytes(size).toString("hex");
}

function hashPassword(password: string, saltHex = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(password, saltHex, 64).toString("hex");
  return `${saltHex}:${hash}`;
}

function verifyPassword(password: string, fullHash: string) {
  if (!fullHash || !fullHash.includes(":")) return false;
  const [salt, saved] = fullHash.split(":");
  const current = crypto.scryptSync(password, salt, 64).toString("hex");
  return crypto.timingSafeEqual(Buffer.from(saved, "hex"), Buffer.from(current, "hex"));
}

function seedAdminIfNeeded() {
  const adminUser = process.env.ADMIN_USERNAME || "admin";
  const adminPass = process.env.ADMIN_PASSWORD || "CHANGE_ME";
  const users = readUsers();
  if (users.some((u) => u.username === adminUser)) return;
  users.push({
    id: randomToken(8),
    username: adminUser,
    role: "admin",
    passwordHash: hashPassword(adminPass),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    invitedBy: "system",
  });
  writeUsers(users);
  addServerLog({ level: "info", source: "auth", message: `Seeded admin user '${adminUser}'` });
}

seedAdminIfNeeded();

export function login(username: string, password: string) {
  const users = readUsers();
  const user = users.find((u) => u.username === username.trim());
  if (!user || !verifyPassword(password, user.passwordHash)) return null;
  const token = randomToken(24);
  sessions.set(token, {
    token,
    username: user.username,
    role: user.role,
    expiresAt: Date.now() + SESSION_TTL_MS,
  });
  addServerLog({ level: "info", source: "auth", message: `Login success: ${user.username}` });
  return { token, user: { username: user.username, role: user.role } };
}

export function getSession(token: string | null | undefined) {
  if (!token) return null;
  const session = sessions.get(token);
  if (!session) return null;
  if (session.expiresAt < Date.now()) {
    sessions.delete(token);
    return null;
  }
  return session;
}

export function listUsers() {
  return readUsers().map((u) => ({
    id: u.id,
    username: u.username,
    role: u.role,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
    invitedBy: u.invitedBy || null,
  }));
}

function createInvite(userId: string) {
  const token = randomToken(24);
  invites.set(token, { userId, expiresAt: Date.now() + INVITE_TTL_MS });
  const frontend = (process.env.FRONTEND_URL || "http://localhost:3000").replace(/\/$/, "");
  return {
    token,
    inviteUrl: `${frontend}/signup?invite=${token}`,
    expiresInSeconds: Math.floor(INVITE_TTL_MS / 1000),
  };
}

export function createUser(username: string, role: Role, invitedBy: string) {
  const name = username.trim().toLowerCase();
  if (!name || name.length < 3) throw new Error("Username too short");
  const users = readUsers();
  if (users.some((u) => u.username === name)) throw new Error("Username already exists");
  const user: User = {
    id: randomToken(8),
    username: name,
    role,
    passwordHash: "",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    invitedBy,
  };
  users.push(user);
  writeUsers(users);
  const invite = createInvite(user.id);
  addServerLog({ level: "info", source: "auth", message: `User created: ${name} (${role}) by ${invitedBy}` });
  return { user: { id: user.id, username: user.username, role: user.role }, ...invite };
}

export function regenerateInvite(userId: string, by: string) {
  const users = readUsers();
  const user = users.find((u) => u.id === userId);
  if (!user) throw new Error("User not found");
  const invite = createInvite(user.id);
  addServerLog({ level: "info", source: "auth", message: `Invite regenerated for ${user.username} by ${by}` });
  return invite;
}

export function resetPassword(userId: string, by: string) {
  const users = readUsers();
  const user = users.find((u) => u.id === userId);
  if (!user) throw new Error("User not found");
  user.passwordHash = "";
  user.updatedAt = new Date().toISOString();
  writeUsers(users);
  const invite = createInvite(user.id);
  addServerLog({ level: "warn", source: "auth", message: `Password reset for ${user.username} by ${by}` });
  return invite;
}

export function deleteUser(userId: string, by: string) {
  const users = readUsers();
  const user = users.find((u) => u.id === userId);
  if (!user) throw new Error("User not found");
  if (user.username === by) throw new Error("You cannot delete your own account");
  writeUsers(users.filter((u) => u.id !== userId));
  addServerLog({ level: "warn", source: "auth", message: `User deleted: ${user.username} by ${by}` });
}

export function completeInvite(inviteToken: string, password: string) {
  if (!password || password.length < 8) throw new Error("Password min length is 8");
  const invite = invites.get(inviteToken);
  if (!invite || invite.expiresAt < Date.now()) throw new Error("Invite expired or invalid");
  const users = readUsers();
  const user = users.find((u) => u.id === invite.userId);
  if (!user) throw new Error("User not found");
  user.passwordHash = hashPassword(password);
  user.updatedAt = new Date().toISOString();
  writeUsers(users);
  invites.delete(inviteToken);
  addServerLog({ level: "info", source: "auth", message: `Invite completed for ${user.username}` });
}

