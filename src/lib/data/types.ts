// Re-export fixture types as the canonical data types for the adapter layer.
// When real host adapters are added, these types become the contract.

export interface Agent {
  id: string;
  name: string;
  role: string;
  status: "active" | "idle" | "error" | "offline";
  model: string;
  lastActive: string;
}

// --- I6: Business work-surface types ---

export interface Project {
  id: string;
  name: string;
  description: string;
  status: "active" | "paused" | "completed" | "archived";
  ownerUserId: string;
  ownerName: string;
  priority: "low" | "normal" | "high";
  startDate: string | null;
  targetDate: string | null;
  taskCount: number;
  /** Present on GET /api/projects/:id. Task lines of this project. */
  tasks?: Task[];
}

export type TaskStatus = "todo" | "in_progress" | "waiting" | "blocked" | "done";

export interface Task {
  id: string;
  title: string;
  /** Task notes as stored (rich text HTML). */
  description: string;
  /** Task notes with tags removed. */
  descriptionText: string;
  status: TaskStatus;
  priority: "low" | "normal" | "high" | "urgent";
  projectId: string;
  projectName: string;
  assigneeUserId: string;
  assigneeName: string;
  dueDate: string;
  percentComplete: number | null;
  parentId: string;
  depth: number;
  actionable: boolean;
  createdAt: string;
  updatedAt: string;
}

// --- Public site types (I4) ---

export interface BusinessProfile {
  name: string;
  slogan: string;
  tagline: string;
  logoUrl: string;
  description: string;
  purpose: string;
  production: string;
  contactEmail: string;
  contactPhone: string;
  address: string;
  website: string;
}

export interface Product {
  id: string;
  name: string;
  tagline: string;
  description: string;
  category: string;
  status: "available" | "beta" | "coming-soon";
  features: string[];
}


// --- Auth + RBAC types (I5) ---

export interface User {
  id: string;
  name: string;
  email: string;
  role: "admin" | "member";
  type: "human" | "agent" | "system";
  status: "active" | "inactive";
  data?: Record<string, unknown>;
}

export interface Session {
  userId: string;
  name: string;
  email: string;
  role: "admin" | "member";
  type: "human" | "agent" | "system";
  /** Set when this login still used the install default password. */
  mustChangePassword?: boolean;
}

// #248 Slice D (rev E section 4.3, 2026-08-31): organizations is the typed
// core platform table. Person organizations (is_person) may hold a lookup to
// their contact record (section 2.7); parent_organization_id set => branch (section 2.7).
// 1.0.53: the Collaboration lists an organization is in are four ticks in `data` (is_branch,
// is_customer, is_partner, is_vendor; src/lib/organizations/lists.ts). The one Organization type
// (`org_type`) is retired: its column stays until a release removes it, and nothing reads it but
// the upgrade step organization-lists-1-0-53.

export interface Organization {
  id: string;
  name: string;
  is_person: boolean;
  parent_organization_id?: string | null;
  /** One-time flag on the Primary Org. */
  is_primary?: boolean;
  data?: Record<string, unknown>;
}

export interface CreateOrganizationInput {
  name: string;
  is_person?: boolean;
  parent_organization_id?: string | null;
  data?: Record<string, unknown>;
}

export interface UpdateOrganizationInput {
  name?: string;
  is_person?: boolean;
  parent_organization_id?: string | null;
  data?: Record<string, unknown>;
}
