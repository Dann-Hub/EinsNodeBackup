'use client';

import { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
    faPlus, faEdit, faTrash, faTimes, faCalendarAlt,
    faMapMarkerAlt, faClock, faExclamationTriangle, faImage
} from '@fortawesome/free-solid-svg-icons';

// --- Types ---
interface EventItem {
    id: string;
    title: string;
    description: string | null;
    category: string | null;
    excerpt: string | null;
    venue: string | null;
    thumbnailUrl: string | null;
    startDate: string;
    endDate: string | null;
    createdAt: string;
    updatedAt: string;
}

interface EventStats {
    totalEvents: number;
    upcomingEvents: number;
    pastEvents: number;
    thisMonthEvents: number;
}

// Predefined event categories — the card eyebrow on the public site.
const EVENT_CATEGORIES = [
    'Symposium',
    'Conference',
    'Workshop',
    'Competition',
    'Outreach',
    'Social',
    'Ceremony',
    'Summit',
];

interface EventFormValues {
    title: string;
    description: string;
    category: string;
    excerpt: string;
    venue: string;
    startDate: string; // datetime-local value
    endDate: string;   // datetime-local value
}

type EventFilter = 'ALL' | 'UPCOMING' | 'PAST';

const EMPTY_FORM: EventFormValues = { title: '', description: '', category: '', excerpt: '', venue: '', startDate: '', endDate: '' };

// Mirrors the backend's imageUploadOptions (JPEG/PNG/GIF/WEBP, 5MB max).
const ALLOWED_THUMBNAIL_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
const MAX_THUMBNAIL_BYTES = 5 * 1024 * 1024;

// Convert an ISO string to a value usable by <input type="datetime-local"> (local time).
function toLocalInputValue(iso: string | null): string {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatEventDate(iso: string): string {
    return new Date(iso).toLocaleString(undefined, {
        weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
        hour: 'numeric', minute: '2-digit',
    });
}

function formatDateRange(startIso: string, endIso: string | null): string {
    if (!endIso) return formatEventDate(startIso);
    const start = new Date(startIso);
    const end = new Date(endIso);
    const sameDay = start.toDateString() === end.toDateString();
    if (sameDay) {
        const endTime = end.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
        return `${formatEventDate(startIso)} – ${endTime}`;
    }
    return `${formatEventDate(startIso)} – ${formatEventDate(endIso)}`;
}

export default function EventsTab() {
    // --- Data States ---
    const [events, setEvents] = useState<EventItem[]>([]);
    const [stats, setStats] = useState<EventStats | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [filter, setFilter] = useState<EventFilter>('ALL');
    const [now, setNow] = useState(() => Date.now());

    // --- Form Modal States ---
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [editingEvent, setEditingEvent] = useState<EventItem | null>(null);
    const [formValues, setFormValues] = useState<EventFormValues>(EMPTY_FORM);
    const [formErrors, setFormErrors] = useState<Partial<Record<keyof EventFormValues, string>>>({});
    const [formLoading, setFormLoading] = useState(false);
    const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);
    const [thumbnailError, setThumbnailError] = useState('');

    // --- Delete Modal States ---
    const [eventToDelete, setEventToDelete] = useState<EventItem | null>(null);
    const [deleteLoading, setDeleteLoading] = useState(false);

    const fetchData = useCallback(() => {
        Promise.all([
            fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/events`, { credentials: 'include' }),
            fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/events/stats`, { credentials: 'include' }),
        ])
            .then(([eventsRes, statsRes]) => {
                if (!eventsRes.ok || !statsRes.ok) {
                    throw new Error('LOAD_FAILED');
                }
                return Promise.all([
                    eventsRes.json() as Promise<EventItem[]>,
                    statsRes.json() as Promise<EventStats>,
                ]);
            })
            .then(([eventsData, statsData]) => {
                setEvents(eventsData);
                setStats(statsData);
                setNow(Date.now());
                setError('');
            })
            .catch((error) => {
                if (error.message === 'LOAD_FAILED') {
                    setError('Could not load events data. Please try again.');
                } else {
                    setError('An unexpected network error occurred.');
                }
            })
            .finally(() => {
                setLoading(false);
            });
    }, []);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    // --- Derived list based on the active filter ---
    const filteredEvents = events.filter((ev) => {
        const start = new Date(ev.startDate).getTime();
        if (filter === 'UPCOMING') return start >= now;
        if (filter === 'PAST') return start < now;
        return true;
    });

    // --- Handlers ---
    const openCreateModal = () => {
        setEditingEvent(null);
        setFormValues(EMPTY_FORM);
        setFormErrors({});
        setThumbnailFile(null);
        setThumbnailError('');
        setIsFormOpen(true);
    };

    const openEditModal = (ev: EventItem) => {
        setEditingEvent(ev);
        setFormValues({
            title: ev.title,
            description: ev.description ?? '',
            category: ev.category ?? '',
            excerpt: ev.excerpt ?? '',
            venue: ev.venue ?? '',
            startDate: toLocalInputValue(ev.startDate),
            endDate: toLocalInputValue(ev.endDate),
        });
        setFormErrors({});
        setThumbnailFile(null);
        setThumbnailError('');
        setIsFormOpen(true);
    };

    const handleThumbnailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0] ?? null;
        if (!file) {
            setThumbnailFile(null);
            setThumbnailError('');
            return;
        }
        if (!ALLOWED_THUMBNAIL_TYPES.includes(file.type)) {
            setThumbnailFile(null);
            setThumbnailError('Only JPEG, PNG, GIF, or WEBP images are allowed.');
            return;
        }
        if (file.size > MAX_THUMBNAIL_BYTES) {
            setThumbnailFile(null);
            setThumbnailError('Image must be 5MB or smaller.');
            return;
        }
        setThumbnailFile(file);
        setThumbnailError('');
    };

    const validateForm = (): boolean => {
        const errors: Partial<Record<keyof EventFormValues, string>> = {};
        const title = formValues.title.trim();

        if (!title) {
            errors.title = 'Title is required.';
        } else if (title.length < 3 || title.length > 100) {
            errors.title = 'Title must be between 3 and 100 characters.';
        }

        if (formValues.description.trim().length > 500) {
            errors.description = 'Description must not exceed 500 characters.';
        }

        if (formValues.excerpt.trim().length > 200) {
            errors.excerpt = 'Excerpt must not exceed 200 characters.';
        }

        if (!formValues.startDate) {
            errors.startDate = 'Start date & time is required.';
        }

        if (formValues.endDate) {
            if (!formValues.startDate) {
                errors.endDate = 'Set a start date first.';
            } else if (new Date(formValues.endDate) <= new Date(formValues.startDate)) {
                errors.endDate = 'End date must be after the start date.';
            }
        }

        setFormErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!validateForm()) return;

        setFormLoading(true);
        try {
            const payload: Record<string, string | null | undefined> = {
                title: formValues.title.trim(),
                description: formValues.description.trim() || undefined,
                // null (not undefined) so clearing these on edit clears them server-side
                category: formValues.category || null,
                excerpt: formValues.excerpt.trim() || null,
                venue: formValues.venue.trim() || undefined,
                startDate: new Date(formValues.startDate).toISOString(),
                endDate: formValues.endDate ? new Date(formValues.endDate).toISOString() : undefined,
            };

            const url = editingEvent
                ? `${process.env.NEXT_PUBLIC_BACKEND_API_URL}/events/${editingEvent.id}`
                : `${process.env.NEXT_PUBLIC_BACKEND_API_URL}/events`;

            const res = await fetch(url, {
                method: editingEvent ? 'PATCH' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify(payload),
            });

            if (res.ok) {
                // Upload the thumbnail (if one was picked) once the event exists.
                if (thumbnailFile) {
                    const saved = await res.json() as EventItem;
                    const formData = new FormData();
                    formData.append('thumbnail', thumbnailFile);
                    const thumbRes = await fetch(
                        `${process.env.NEXT_PUBLIC_BACKEND_API_URL}/events/${saved.id}/thumbnail`,
                        { method: 'POST', credentials: 'include', body: formData },
                    );
                    if (!thumbRes.ok) {
                        const body = await thumbRes.json().catch(() => null) as { message?: string | string[] } | null;
                        const message = Array.isArray(body?.message) ? body.message[0] : body?.message;
                        toast.error(message || 'Event saved, but the thumbnail upload failed.');
                        setIsFormOpen(false);
                        void fetchData();
                        return;
                    }
                }
                toast.success(editingEvent ? 'Event updated successfully.' : 'Event created successfully.');
                setIsFormOpen(false);
                void fetchData();
            } else {
                const body = await res.json().catch(() => null) as { message?: string | string[] } | null;
                const message = Array.isArray(body?.message) ? body.message[0] : body?.message;
                toast.error(message || (editingEvent ? 'Failed to update event.' : 'Failed to create event.'));
            }
        } catch {
            toast.error('Network error. Please try again.');
        } finally {
            setFormLoading(false);
        }
    };

    const handleDelete = async () => {
        if (!eventToDelete) return;
        setDeleteLoading(true);
        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/events/${eventToDelete.id}`, {
                method: 'DELETE',
                credentials: 'include',
            });

            if (res.ok) {
                // 204 No Content — do not parse a body.
                toast.success('Event deleted.');
                setEventToDelete(null);
                void fetchData();
            } else {
                toast.error('Failed to delete event.');
            }
        } catch {
            toast.error('Network error. Please try again.');
        } finally {
            setDeleteLoading(false);
        }
    };

    // --- Render States ---
    if (error) {
        return <div className="rounded-md bg-red-50 p-4 text-sm text-red-700 border border-red-200">{error}</div>;
    }

    if (loading) {
        return (
            <div className="text-center py-20 text-ink-muted font-semibold tracking-wide flex flex-col items-center gap-3">
                <div className="w-6 h-6 border-2 border-t-amber-accent border-transparent rounded-full animate-spin" />
                <span>Syncing event schedules...</span>
            </div>
        );
    }

    return (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-3 duration-500">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
                <div>
                    <h1 className="font-display text-3xl font-bold text-ink tracking-tight">Events Management</h1>
                    <p className="text-ink-muted mt-1 text-sm">Plan, publish, and track association events.</p>
                </div>
                <button
                    onClick={openCreateModal}
                    className="px-6 py-2.5 bg-navy-950 text-ink-inverse rounded-md font-bold text-sm hover:bg-navy-900 transition-all w-fit"
                >
                    <FontAwesomeIcon icon={faPlus} className="mr-2" />
                    Create Event
                </button>
            </div>

            {/* Stat Cards */}
            {stats && (
                <div className="grid grid-cols-1 gap-px bg-line border border-line rounded-md overflow-hidden sm:grid-cols-2 lg:grid-cols-4 animate-in fade-in duration-500" style={{ animationDelay: '100ms' }}>
                    <StatCard title="TOTAL EVENTS" value={stats.totalEvents} subtitle="All events on record" />
                    <StatCard title="UPCOMING" value={stats.upcomingEvents} subtitle="Scheduled for the future" />
                    <StatCard title="PAST" value={stats.pastEvents} subtitle="Completed events" />
                    <StatCard title="THIS MONTH" value={stats.thisMonthEvents} subtitle="Happening this month" />
                </div>
            )}

            {/* Filter Tabs */}
            <div className="flex gap-1.5">
                {(['ALL', 'UPCOMING', 'PAST'] as EventFilter[]).map((f) => (
                    <button
                        key={f}
                        onClick={() => setFilter(f)}
                        className={`px-4 py-2 rounded-md text-xs font-bold uppercase tracking-widest transition-colors ${
                            filter === f
                                ? 'bg-navy-950 text-ink-inverse'
                                : 'text-ink-muted hover:text-ink hover:bg-panel-alt'
                        }`}
                    >
                        {f === 'ALL' ? 'All' : f === 'UPCOMING' ? 'Upcoming' : 'Past'}
                    </button>
                ))}
            </div>

            {/* Events Grid */}
            {filteredEvents.length > 0 ? (
                <div
                    className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 animate-in fade-in duration-500"
                    style={{ animationDelay: '200ms' }}
                >
                    {filteredEvents.map((ev) => {
                        const isUpcoming = new Date(ev.startDate).getTime() >= now;
                        return (
                            <div
                                key={ev.id}
                                className="group bg-card border border-line rounded-md overflow-hidden hover:border-navy-900/30 transition-colors flex flex-col"
                            >
                                {/* banner */}
                                <button
                                    onClick={() => openEditModal(ev)}
                                    className="relative block h-28 w-full overflow-hidden bg-panel-alt text-left"
                                >
                                    {ev.thumbnailUrl ? (
                                        /* eslint-disable-next-line @next/next/no-img-element */
                                        <img src={ev.thumbnailUrl} alt="" className="h-full w-full object-cover" />
                                    ) : (
                                        <span className="flex h-full w-full items-center justify-center">
                                            <FontAwesomeIcon icon={faImage} className="text-ink-faint/40 text-lg" />
                                        </span>
                                    )}
                                    <span
                                        className={`absolute top-2.5 left-2.5 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-tight ${
                                            isUpcoming
                                                ? 'bg-badge-green-bg text-badge-green-text'
                                                : 'bg-card/90 text-ink-muted border border-line'
                                        }`}
                                    >
                                        {isUpcoming ? 'Upcoming' : 'Past'}
                                    </span>
                                    {ev.category && (
                                        <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-tight bg-badge-blue-bg text-badge-blue-text">
                                            {ev.category}
                                        </span>
                                    )}
                                </button>

                                {/* body */}
                                <div className="flex flex-1 flex-col p-4">
                                    <button onClick={() => openEditModal(ev)} className="min-w-0 text-left">
                                        <div className="text-sm font-bold text-ink leading-snug line-clamp-1">{ev.title}</div>
                                        {(ev.excerpt || ev.description) && (
                                            <p className="text-xs text-ink-faint mt-1 leading-relaxed line-clamp-2">
                                                {ev.excerpt || ev.description}
                                            </p>
                                        )}
                                    </button>
                                    <div className="mt-3 pt-3 border-t border-line-soft flex items-end justify-between gap-3">
                                        <div className="min-w-0 space-y-1 text-[11px] font-medium text-ink-muted">
                                            <div className="flex items-center gap-1.5 truncate">
                                                <FontAwesomeIcon icon={faClock} className="text-ink-faint/60 w-3 h-3 flex-shrink-0" />
                                                <span className="truncate">{formatDateRange(ev.startDate, ev.endDate)}</span>
                                            </div>
                                            {ev.venue && (
                                                <div className="flex items-center gap-1.5 truncate">
                                                    <FontAwesomeIcon icon={faMapMarkerAlt} className="text-ink-faint/60 w-3 h-3 flex-shrink-0" />
                                                    <span className="truncate">{ev.venue}</span>
                                                </div>
                                            )}
                                        </div>
                                        <div className="flex gap-1 flex-shrink-0">
                                            <button
                                                onClick={() => openEditModal(ev)}
                                                className="h-7 w-7 rounded-md flex items-center justify-center text-xs text-ink-faint border border-transparent hover:border-line hover:text-ink transition-all"
                                                title="Edit Event"
                                            >
                                                <FontAwesomeIcon icon={faEdit} />
                                            </button>
                                            <button
                                                onClick={() => setEventToDelete(ev)}
                                                className="h-7 w-7 rounded-md flex items-center justify-center text-xs text-ink-faint border border-transparent hover:border-line hover:text-danger transition-all"
                                                title="Delete Event"
                                            >
                                                <FontAwesomeIcon icon={faTrash} />
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            ) : (
                <div className="py-20 text-center rounded-md bg-card border border-dashed border-line animate-in fade-in duration-500">
                    <FontAwesomeIcon icon={faCalendarAlt} className="text-ink-faint/30 text-4xl mb-4" />
                    <p className="text-ink-muted font-bold text-sm">
                        {filter === 'ALL'
                            ? 'No events created yet. Click "Create Event" to schedule one.'
                            : filter === 'UPCOMING'
                                ? 'No upcoming events scheduled.'
                                : 'No past events on record.'}
                    </p>
                </div>
            )}

            {/* Create / Edit Modal */}
            {isFormOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-slate-900/40 backdrop-blur-md">
                    <div className="bg-card p-8 rounded-lg border border-line w-full max-w-lg shadow-2xl relative max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-200">
                        <button
                            onClick={() => !formLoading && setIsFormOpen(false)}
                            className="absolute top-6 right-6 text-ink-faint hover:text-ink transition-colors"
                            disabled={formLoading}
                        >
                            <FontAwesomeIcon icon={faTimes} />
                        </button>

                        <div className="flex items-center gap-3 mb-6">
                            <div className="h-10 w-10 bg-navy-950 text-amber-accent flex items-center justify-center rounded-md">
                                <FontAwesomeIcon icon={editingEvent ? faEdit : faPlus} size="sm" />
                            </div>
                            <div>
                                <h3 className="font-display text-xl font-bold text-ink">
                                    {editingEvent ? 'Edit Event' : 'Create New Event'}
                                </h3>
                                <p className="text-[10px] font-bold text-ink-faint uppercase tracking-widest">
                                    Association Event Scheduling
                                </p>
                            </div>
                        </div>

                        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
                            <div className="space-y-1.5">
                                <label className="text-[11px] font-bold uppercase text-ink-faint tracking-wider ml-1">
                                    Event Title <span className="text-red-400">*</span>
                                </label>
                                <input
                                    required
                                    autoFocus
                                    maxLength={100}
                                    className={`w-full bg-panel border rounded-md px-4 py-3 focus:border-navy-900 transition-all outline-none text-sm font-semibold ${formErrors.title ? 'border-red-300' : 'border-line'}`}
                                    placeholder="e.g. Annual General Meeting"
                                    value={formValues.title}
                                    onChange={(e) => setFormValues({ ...formValues, title: e.target.value })}
                                />
                                {formErrors.title && <p className="text-xs text-red-500 ml-1">{formErrors.title}</p>}
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-[11px] font-bold uppercase text-ink-faint tracking-wider ml-1">Description</label>
                                <textarea
                                    rows={3}
                                    maxLength={500}
                                    className={`w-full bg-panel border rounded-md px-4 py-3 focus:border-navy-900 transition-all outline-none text-sm resize-none ${formErrors.description ? 'border-red-300' : 'border-line'}`}
                                    placeholder="Brief details about the event (optional)"
                                    value={formValues.description}
                                    onChange={(e) => setFormValues({ ...formValues, description: e.target.value })}
                                />
                                <div className="flex justify-between ml-1">
                                    {formErrors.description
                                        ? <p className="text-xs text-red-500">{formErrors.description}</p>
                                        : <span />}
                                    <p className="text-[10px] text-ink-faint font-semibold">{formValues.description.length}/500</p>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <label className="text-[11px] font-bold uppercase text-ink-faint tracking-wider ml-1">Category</label>
                                    <select
                                        className="w-full bg-panel border border-line rounded-md px-4 py-3 focus:border-navy-900 transition-all outline-none text-sm"
                                        value={formValues.category}
                                        onChange={(e) => setFormValues({ ...formValues, category: e.target.value })}
                                    >
                                        <option value="">No category</option>
                                        {formValues.category && !EVENT_CATEGORIES.includes(formValues.category) && (
                                            <option value={formValues.category}>{formValues.category}</option>
                                        )}
                                        {EVENT_CATEGORIES.map((c) => (
                                            <option key={c} value={c}>{c}</option>
                                        ))}
                                    </select>
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-[11px] font-bold uppercase text-ink-faint tracking-wider ml-1">Card excerpt</label>
                                    <input
                                        maxLength={200}
                                        className={`w-full bg-panel border rounded-md px-4 py-3 focus:border-navy-900 transition-all outline-none text-sm ${formErrors.excerpt ? 'border-red-300' : 'border-line'}`}
                                        placeholder="One-line blurb for the public card (optional)"
                                        value={formValues.excerpt}
                                        onChange={(e) => setFormValues({ ...formValues, excerpt: e.target.value })}
                                    />
                                    {formErrors.excerpt && <p className="text-xs text-red-500 ml-1">{formErrors.excerpt}</p>}
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-[11px] font-bold uppercase text-ink-faint tracking-wider ml-1">Venue</label>
                                <input
                                    className="w-full bg-panel border border-line rounded-md px-4 py-3 focus:border-navy-900 transition-all outline-none text-sm"
                                    placeholder="e.g. Main Auditorium (optional)"
                                    value={formValues.venue}
                                    onChange={(e) => setFormValues({ ...formValues, venue: e.target.value })}
                                />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <label className="text-[11px] font-bold uppercase text-ink-faint tracking-wider ml-1">
                                        Starts <span className="text-red-400">*</span>
                                    </label>
                                    <input
                                        required
                                        type="datetime-local"
                                        className={`w-full bg-panel border rounded-md px-4 py-3 focus:border-navy-900 transition-all outline-none text-sm ${formErrors.startDate ? 'border-red-300' : 'border-line'}`}
                                        value={formValues.startDate}
                                        onChange={(e) => setFormValues({ ...formValues, startDate: e.target.value })}
                                    />
                                    {formErrors.startDate && <p className="text-xs text-red-500 ml-1">{formErrors.startDate}</p>}
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-[11px] font-bold uppercase text-ink-faint tracking-wider ml-1">Ends</label>
                                    <input
                                        type="datetime-local"
                                        className={`w-full bg-panel border rounded-md px-4 py-3 focus:border-navy-900 transition-all outline-none text-sm ${formErrors.endDate ? 'border-red-300' : 'border-line'}`}
                                        value={formValues.endDate}
                                        onChange={(e) => setFormValues({ ...formValues, endDate: e.target.value })}
                                    />
                                    {formErrors.endDate && <p className="text-xs text-red-500 ml-1">{formErrors.endDate}</p>}
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-[11px] font-bold uppercase text-ink-faint tracking-wider ml-1">Thumbnail</label>
                                <div className="flex items-center gap-3">
                                    {(thumbnailFile || editingEvent?.thumbnailUrl) && (
                                        /* eslint-disable-next-line @next/next/no-img-element */
                                        <img
                                            src={thumbnailFile ? URL.createObjectURL(thumbnailFile) : editingEvent!.thumbnailUrl!}
                                            alt="Thumbnail preview"
                                            className="h-14 w-20 rounded-md object-cover border border-line flex-shrink-0"
                                        />
                                    )}
                                    <input
                                        type="file"
                                        accept="image/jpeg,image/png,image/gif,image/webp"
                                        onChange={handleThumbnailChange}
                                        className={`w-full text-sm text-ink-muted file:mr-3 file:py-2 file:px-4 file:rounded-md file:border-0 file:bg-panel-alt file:text-xs file:font-bold file:uppercase file:tracking-widest file:text-ink-muted hover:file:bg-line-soft file:cursor-pointer bg-panel border rounded-md px-3 py-2 ${thumbnailError ? 'border-red-300' : 'border-line'}`}
                                    />
                                </div>
                                {thumbnailError
                                    ? <p className="text-xs text-red-500 ml-1">{thumbnailError}</p>
                                    : <p className="text-[10px] text-ink-faint font-semibold ml-1">JPEG, PNG, GIF, or WEBP — max 5MB (optional)</p>}
                            </div>

                            <div className="pt-2">
                                <button
                                    type="submit"
                                    disabled={formLoading}
                                    className="w-full py-4 bg-navy-950 text-ink-inverse rounded-md font-bold text-[12px] uppercase tracking-widest hover:bg-navy-900 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                                >
                                    {formLoading && (
                                        <div className="w-4 h-4 border-2 border-t-white border-white/30 rounded-full animate-spin" />
                                    )}
                                    {formLoading
                                        ? (editingEvent ? 'Updating...' : 'Creating...')
                                        : (editingEvent ? 'Save Changes' : 'Create Event')}
                                </button>
                                <button
                                    type="button"
                                    disabled={formLoading}
                                    onClick={() => setIsFormOpen(false)}
                                    className="w-full mt-2 py-2 text-[10px] font-bold text-ink-faint uppercase tracking-widest hover:text-ink-muted transition-colors disabled:opacity-50"
                                >
                                    Discard
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Delete Confirmation Modal */}
            {eventToDelete && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-slate-900/40 backdrop-blur-md">
                    <div className="bg-card p-8 rounded-lg border border-line w-full max-w-sm shadow-2xl text-center animate-in fade-in zoom-in-95 duration-200">
                        <div className="w-14 h-14 rounded-full bg-red-50 border border-red-100 flex items-center justify-center text-danger mx-auto mb-4">
                            <FontAwesomeIcon icon={faExclamationTriangle} />
                        </div>
                        <h3 className="font-display text-lg font-bold text-ink mb-2">Delete Event?</h3>
                        <p className="text-sm text-ink-muted mb-6 leading-relaxed">
                            You are about to permanently delete{' '}
                            <span className="font-bold text-ink">&quot;{eventToDelete.title}&quot;</span>.
                            This action cannot be undone.
                        </p>
                        <div className="flex gap-3">
                            <button
                                onClick={() => setEventToDelete(null)}
                                disabled={deleteLoading}
                                className="flex-1 py-3 bg-panel-alt text-ink-muted rounded-md font-bold text-xs uppercase tracking-widest hover:bg-line-soft transition-colors disabled:opacity-50"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleDelete}
                                disabled={deleteLoading}
                                className="flex-1 py-3 bg-red-600 text-white rounded-md font-bold text-xs uppercase tracking-widest hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                            >
                                {deleteLoading && (
                                    <div className="w-3.5 h-3.5 border-2 border-t-white border-white/30 rounded-full animate-spin" />
                                )}
                                {deleteLoading ? 'Deleting...' : 'Delete'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

// StatCard Sub-Component (matches DashboardTab pattern)
function StatCard({ title, value, subtitle }: { title: string; value: number; subtitle: string; }) {
    const display = value < 100 ? String(value).padStart(2, '0') : value.toLocaleString();
    return (
        <div className="bg-card p-5 transition-colors group">
            <p className="text-[11.5px] font-bold text-ink-faint uppercase tracking-wider">{title}</p>
            <p className="font-display mt-1.5 text-[34px] leading-tight font-bold text-ink">{display}</p>
            <p className="mt-1 text-xs text-ink-muted leading-relaxed">{subtitle}</p>
        </div>
    );
}
