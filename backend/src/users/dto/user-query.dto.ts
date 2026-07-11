import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { Transform, Type } from 'class-transformer';

export const USER_TABS = [
  'all',
  'admins',
  'patrons',
  'executives',
  'members',
  'unlinked',
] as const;
export type UserTab = (typeof USER_TABS)[number];

export const USER_SORT_FIELDS = [
  'createdAt',
  'email',
  'userName',
  'role',
] as const;
export type UserSortField = (typeof USER_SORT_FIELDS)[number];

export class UserQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  // Matches email, display name, and the linked member's name/identifier
  @IsOptional()
  @Transform(
    ({ value }) => (typeof value === 'string' ? value.trim() : value) as string,
  )
  @IsString()
  search?: string;

  // Quick tabs: role slices plus derived groups (executives = linked member
  // holds a current term; unlinked = no member record attached)
  @IsOptional()
  @IsIn(USER_TABS)
  tab?: UserTab = 'all';

  // Secondary filter, composable with any tab
  @IsOptional()
  @IsIn(['any', 'linked', 'unlinked'])
  linked?: 'any' | 'linked' | 'unlinked';

  @IsOptional()
  @IsIn(USER_SORT_FIELDS)
  sortBy?: UserSortField = 'createdAt';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  order?: 'asc' | 'desc' = 'desc';
}
