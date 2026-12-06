export interface AuditRow {
  id: number;
  ts: number;
  userId: string;
  userName: string;
  campaignId: string | null;
  action: string;
  target: string;
  detail: string;
}
