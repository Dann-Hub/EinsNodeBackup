import { MemberCategory } from '@prisma/client';

/**
 * Level 100 (or unknown) students are freshers, levels 200-400 are
 * continuing students, and above 400 (500+) they have graduated
 * (ALUMNI). Shared by admin/bulk member creation and self-registration
 * so both paths classify identically.
 */
export function determineMemberCategory(
  level?: string | number | null,
): MemberCategory {
  if (!level) return MemberCategory.FRESHER;

  const cleanLevel = level.toString().trim().toLowerCase();

  if (['500', '600'].some((l) => cleanLevel.includes(l))) {
    return MemberCategory.ALUMNI;
  }

  if (['200', '300', '400'].some((l) => cleanLevel.includes(l))) {
    return MemberCategory.CONTINUING;
  }

  return MemberCategory.FRESHER;
}
