export class AuditLogQueryDto {
  page?: number = 1;
  limit?: number = 20;
  action?: string;
  entity?: string;
  search?: string;
}
