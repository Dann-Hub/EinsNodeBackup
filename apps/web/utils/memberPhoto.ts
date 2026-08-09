/**
 * Optional fallback portrait service.
 *
 * Some institutions publish member portraits at a predictable URL keyed by a
 * student/reference number (the university SIS this app was first built for
 * did). That is deployment-specific, so it is configuration rather than a
 * constant: set NEXT_PUBLIC_MEMBER_PHOTO_BASE_URL to the directory holding the
 * images, and `<base>/<referenceNumber>.jpg` is tried when a member has no
 * uploaded photo. Leave it unset and members simply have no fallback portrait.
 *
 * Because it is baked into the client bundle at build time, changing it means
 * rebuilding the frontend image, not just redeploying it — the same rule as
 * every other NEXT_PUBLIC_* value.
 */
const PHOTO_BASE = process.env.NEXT_PUBLIC_MEMBER_PHOTO_BASE_URL?.replace(/\/$/, '');

const API_BASE = process.env.NEXT_PUBLIC_BACKEND_API_URL;

/**
 * Resolve the photo to display for a member.
 *
 * A manually uploaded photo (`photoUrl`) always wins. When none exists and a
 * fallback service is configured, fall back to its portrait for the member's
 * reference number. That URL is a guess — the portrait may not exist for every
 * reference number — so render sites must handle image load errors
 * (e.g. onError → placeholder) rather than assume the URL resolves.
 */
export function getMemberPhotoUrl(member: {
    photoUrl?: string | null;
    referenceNumber?: string | null;
}): string | null {
    const { photoUrl, referenceNumber } = member;
    if (photoUrl && photoUrl !== 'undefined' && photoUrl !== 'null') {
        return photoUrl.startsWith('http') ? photoUrl : `${API_BASE}${photoUrl}`;
    }
    if (PHOTO_BASE && referenceNumber?.trim()) {
        return `${PHOTO_BASE}/${encodeURIComponent(referenceNumber.trim())}.jpg`;
    }
    return null;
}
