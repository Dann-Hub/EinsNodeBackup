/**
 * The authenticated user attached to a request by the JWT strategy.
 * Shared across all services that record audit logs or ownership.
 */
export type ActiveUserPayload = {
  id: string;
  email: string;
  name?: string | null;
  userName?: string | null;
  role?: string;
};
