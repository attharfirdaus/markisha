import type { components } from "@markisha/contracts";

export type Block = components["schemas"]["Block"];
export type BlockCreate = components["schemas"]["BlockCreate"];
export type BlockPatch = components["schemas"]["BlockPatch"];
export type BlockSnapshot = components["schemas"]["BlockSnapshot"];
export type CameraConfig = components["schemas"]["CameraConfig"];
export type DisplayPayload = components["schemas"]["DisplayPayload"];
export type Incident = components["schemas"]["Incident"];
export type IngestAck = components["schemas"]["IngestAck"];
export type LoginRequest = components["schemas"]["LoginRequest"];
export type LoginResponse = components["schemas"]["LoginResponse"];
export type Lot = components["schemas"]["Lot"];
export type LotPatch = components["schemas"]["LotPatch"];
export type LotSnapshot = components["schemas"]["LotSnapshot"];
export type LotSnapshotUpdated = components["schemas"]["LotSnapshotUpdated"];
export type LotStatus = components["schemas"]["LotStatus"];
export type Notification = components["schemas"]["Notification"];
export type Officer = components["schemas"]["Officer"];
export type OfficerNotificationDetail = components["schemas"]["OfficerNotificationDetail"];
export type Problem = components["schemas"]["Problem"];
export type Slot = components["schemas"]["Slot"];
export type SlotInput = components["schemas"]["SlotInput"];
export type SlotObservationBatch = components["schemas"]["SlotObservationBatch"];
export type SlotReplaceRequest = components["schemas"]["SlotReplaceRequest"];
export type TelegramOutbound = components["schemas"]["TelegramOutbound"];
export type Thresholds = components["schemas"]["Thresholds"];
export type ViolationReport = components["schemas"]["ViolationReport"];

export type LotKind = "faculty_lot" | "event_pocket";
export type CameraSourceType = "rtsp" | "http" | "file";
export type CameraHealth = "online" | "offline" | "unknown";
export type OfficerRole = "patrol" | "gate";
export type IncidentType = "outside_marking" | "lot_full" | "event_early_warning";
export type IncidentStatus = "open" | "acknowledged" | "resolved" | "expired";
export type DashboardRole = "head_security" | "upt_k3l" | "leadership" | "system_admin";

export interface DashboardUserRecord {
  id: string;
  username: string;
  name: string;
  passwordSalt: string;
  passwordHash: string;
  roles: DashboardRole[];
}

export interface AuthContext {
  userId: string;
  roles: DashboardRole[];
}

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface LotRecord {
  id: string;
  name: string;
  kind: LotKind;
  location: GeoPoint;
  capacityOfficial: number;
  isActive: boolean;
}

export interface BlockRecord {
  id: string;
  lotId: string;
  name: string;
  cameraId: string | null;
}

export interface CameraRecord {
  id: string;
  blockId: string;
  source: { type: CameraSourceType; uri: string };
  lastSeenAt: string | null;
  health: CameraHealth;
  configUpdatedAt: string;
}

export interface SlotRecord {
  id: string;
  blockId: string;
  code: string;
  polygon: [number, number][];
  isReserved: boolean;
  reservedLabel: string | null;
}

export interface SlotState {
  slotId: string;
  occupied: boolean;
  confidence: number;
  observedAt: string;
}

export interface DisplayRecord {
  id: string;
  name: string;
  lots: Array<{ lotId: string; direction: string }>;
}

export interface OfficerRecord {
  id: string;
  name: string;
  phoneE164: string;
  telegramChatId: string;
  role: OfficerRole;
}

export interface ShiftRecord {
  id: string;
  officerId: string;
  lotIds: string[];
  startsAt: string;
  endsAt: string;
}

export interface IncidentRecord {
  id: string;
  type: IncidentType;
  lotId: string;
  blockId: string | null;
  startedAt: string;
  confirmedAt: string;
  status: IncidentStatus;
  photoRef: string | null;
  eventId: string | null;
}

export interface NotificationRecord {
  id: string;
  incidentId: string;
  officerId: string;
  channel: "telegram";
  sentAt: string;
  deliveredAt: string | null;
  acknowledgedAt: string | null;
  resolvedAt: string | null;
}
