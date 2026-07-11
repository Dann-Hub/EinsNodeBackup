const SIS_PHOTO_BASE = 'https://sis.uenr.edu.gh/Theacademictrackerqueue/Studentphotos';

const API_BASE = process.env.NEXT_PUBLIC_BACKEND_API_URL;

/**
 * Resolve the photo to display for a member.
 *
 * A manually uploaded photo (`photoUrl`) always wins. When none exists, fall
 * back to the university SIS portrait, which is publicly addressable by the
 * member's reference number. The SIS URL is a guess — the portrait may not
 * exist for every reference number — so render sites must handle image load
 * errors (e.g. onError → placeholder) rather than assume the URL resolves.
 */
export function getMemberPhotoUrl(member: {
    photoUrl?: string | null;
    referenceNumber?: string | null;
}): string | null {
    const { photoUrl, referenceNumber } = member;
    if (photoUrl && photoUrl !== 'undefined' && photoUrl !== 'null') {
        return photoUrl.startsWith('http') ? photoUrl : `${API_BASE}${photoUrl}`;
    }
    if (referenceNumber?.trim()) {
        return `${SIS_PHOTO_BASE}/${encodeURIComponent(referenceNumber.trim())}.jpg`;
    }
    return null;
}
