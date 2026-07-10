'use client';

import { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import { useDashboardSocket } from '@/app/hooks/useDashboardSocket';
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

interface EventFormValues {
    title: string;
    description: string;
    venue: string;
    startDate: string; // datetime-local value
    endDate: string;   // datetime-local value
}

type EventFilter = 'ALL' | 'UPCOMING' | 'PAST';

const EMPTY_FORM: EventFormValues = { title: '', description: '', venue: '', startDate: '', endDate: '' };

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

    useDashboardSocket('global_dashboard_updated', fetchData);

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
            const payload: Record<string, string | undefined> = {
                title: formValues.title.trim(),
                description: formValues.description.trim() || undefined,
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
        return <div className="rounded-xl bg-red-50 p-4 text-sm text-red-700 border border-red-200">{error}</div>;
    }

    if (loading) {
        return (
            <div className="text-center py-20 text-slate-500 font-semibold tracking-wide flex flex-col items-center gap-3">
                <div className="w-6 h-6 border-2 border-t-[#facc15] border-transparent rounded-full animate-spin" />
                <span>Syncing event schedules...</span>
            </div>
        );
    }

    return (
        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-3 duration-500">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pb-2">
                <div className="flex flex-col gap-1.5">
                    <h1 className="text-3xl font-black text-[#091530] tracking-tight">Events Management</h1>
                    <p className="text-slate-500 text-sm">Plan, publish, and track association events.</p>
                </div>
                <button
                    onClick={openCreateModal}
                    className="px-5 py-3 bg-[#091530] text-white rounded-xl font-bold text-xs uppercase tracking-widest shadow-lg hover:bg-[#0d1f45] transition-all active:scale-95 w-fit"
                >
                    <FontAwesomeIcon icon={faPlus} className="mr-2" />
                    Create Event
                </button>
            </div>

            {/* Stat Cards */}
            {stats && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 animate-in fade-in duration-500" style={{ animationDelay: '100ms' }}>
                    <StatCard title="TOTAL EVENTS" value={stats.totalEvents} subtitle="All events on record" />
                    <StatCard title="UPCOMING" value={stats.upcomingEvents} subtitle="Scheduled for the future" />
                    <StatCard title="PAST" value={stats.pastEvents} subtitle="Completed events" />
                    <StatCard title="THIS MONTH" value={stats.thisMonthEvents} subtitle="Happening this month" />
                </div>
            )}

            {/* Filter Tabs */}
            <div className="flex gap-2 bg-white border border-slate-200/80 rounded-xl p-1.5 w-fit shadow-sm">
                {(['ALL', 'UPCOMING', 'PAST'] as EventFilter[]).map((f) => (
                    <button
                        key={f}
                        onClick={() => setFilter(f)}
                        className={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-widest transition-colors ${
                            filter === f
                                ? 'bg-[#091530] text-white shadow-sm'
                                : 'text-slate-500 hover:text-[#091530] hover:bg-slate-50'
                        }`}
                    >
                        {f === 'ALL' ? 'All' : f === 'UPCOMING' ? 'Upcoming' : 'Past'}
                    </button>
                ))}
            </div>

            {/* Events List */}
            <div className="overflow-hidden rounded-2xl bg-white shadow-sm border border-slate-200/80 animate-in fade-in duration-500" style={{ animationDelay: '200ms' }}>
                {filteredEvents.length > 0 ? (
                    <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-slate-100">
                            <thead className="bg-slate-50/80">
                            <tr>
                                <th scope="col" className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase tracking-widest">Event</th>
                                <th scope="col" className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase tracking-widest">Venue</th>
                                <th scope="col" className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase tracking-widest">Date & Time</th>
                                <th scope="col" className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase tracking-widest">Status</th>
                                <th scope="col" className="px-6 py-4 text-right text-xs font-bold text-slate-500 uppercase tracking-widest">Actions</th>
                            </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 bg-white">
                            {filteredEvents.map((ev) => {
                                const isUpcoming = new Date(ev.startDate).getTime() >= now;
                                return (
                                    <tr key={ev.id} className="hover:bg-slate-50/70 transition-colors">
                                        <td className="px-6 py-4">
                                            <div className="flex items-center gap-3">
                                                {ev.thumbnailUrl ? (
                                                    /* eslint-disable-next-line @next/next/no-img-element */
                                                    <img
                                                        src={ev.thumbnailUrl}
                                                        alt=""
                                                        className="h-10 w-14 rounded-lg object-cover border border-slate-200 flex-shrink-0"
                                                    />
                                                ) : (
                                                    <div className="h-10 w-14 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center flex-shrink-0">
                                                        <FontAwesomeIcon icon={faImage} className="text-slate-300 text-xs" />
                                                    </div>
                                                )}
                                                <div className="min-w-0">
                                                    <div className="text-sm font-semibold text-[#091530]">{ev.title}</div>
                                                    {ev.description && (
                                                        <div className="text-xs text-slate-400 mt-0.5 max-w-xs truncate">{ev.description}</div>
                                                    )}
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500">
                                            {ev.venue ? (
                                                <span className="inline-flex items-center gap-1.5">
                                                    <FontAwesomeIcon icon={faMapMarkerAlt} className="text-slate-300 w-3 h-3" />
                                                    {ev.venue}
                                                </span>
                                            ) : (
                                                <span className="text-slate-300">—</span>
                                            )}
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500">
                                            <span className="inline-flex items-center gap-1.5">
                                                <FontAwesomeIcon icon={faClock} className="text-slate-300 w-3 h-3" />
                                                {formatDateRange(ev.startDate, ev.endDate)}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            {isUpcoming ? (
                                                <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-50 text-emerald-600 border border-emerald-100">
                                                    Upcoming
                                                </span>
                                            ) : (
                                                <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-100 text-slate-500 border border-slate-200">
                                                    Past
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-right">
                                            <div className="flex justify-end gap-1.5">
                                                <button
                                                    onClick={() => openEditModal(ev)}
                                                    className="h-8 w-8 rounded-lg flex items-center justify-center text-xs text-slate-400 hover:text-amber-500 hover:bg-amber-50 transition-all"
                                                    title="Edit Event"
                                                >
                                                    <FontAwesomeIcon icon={faEdit} />
                                                </button>
                                                <button
                                                    onClick={() => setEventToDelete(ev)}
                                                    className="h-8 w-8 rounded-lg flex items-center justify-center text-xs text-slate-400 hover:text-red-500 hover:bg-red-50 transition-all"
                                                    title="Delete Event"
                                                >
                                                    <FontAwesomeIcon icon={faTrash} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <div className="py-20 text-center">
                        <FontAwesomeIcon icon={faCalendarAlt} className="text-slate-200 text-4xl mb-4" />
                        <p className="text-slate-400 font-bold text-sm">
                            {filter === 'ALL'
                                ? 'No events created yet. Click "Create Event" to schedule one.'
                                : filter === 'UPCOMING'
                                    ? 'No upcoming events scheduled.'
                                    : 'No past events on record.'}
                        </p>
                    </div>
                )}
            </div>

            {/* Create / Edit Modal */}
            {isFormOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-slate-900/40 backdrop-blur-md">
                    <div className="bg-white p-8 rounded-3xl w-full max-w-lg shadow-2xl relative max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-200">
                        <button
                            onClick={() => !formLoading && setIsFormOpen(false)}
                            className="absolute top-6 right-6 text-slate-300 hover:text-slate-900 transition-colors"
                            disabled={formLoading}
                        >
                            <FontAwesomeIcon icon={faTimes} />
                        </button>

                        <div className="flex items-center gap-3 mb-6">
                            <div className="h-10 w-10 bg-[#091530] text-white flex items-center justify-center rounded-xl shadow-md">
                                <FontAwesomeIcon icon={editingEvent ? faEdit : faPlus} size="sm" />
                            </div>
                            <div>
                                <h3 className="text-xl font-black text-slate-900">
                                    {editingEvent ? 'Edit Event' : 'Create New Event'}
                                </h3>
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                                    Association Event Scheduling
                                </p>
                            </div>
                        </div>

                        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
                            <div className="space-y-1.5">
                                <label className="text-[11px] font-black uppercase text-slate-400 ml-1">
                                    Event Title <span className="text-red-400">*</span>
                                </label>
                                <input
                                    required
                                    autoFocus
                                    maxLength={100}
                                    className={`w-full bg-slate-50 border rounded-xl px-4 py-3 focus:ring-4 focus:ring-[#091530]/10 focus:border-[#091530] transition-all outline-none text-sm font-semibold ${formErrors.title ? 'border-red-300' : 'border-slate-200'}`}
                                    placeholder="e.g. Annual General Meeting"
                                    value={formValues.title}
                                    onChange={(e) => setFormValues({ ...formValues, title: e.target.value })}
                                />
                                {formErrors.title && <p className="text-xs text-red-500 ml-1">{formErrors.title}</p>}
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-[11px] font-black uppercase text-slate-400 ml-1">Description</label>
                                <textarea
                                    rows={3}
                                    maxLength={500}
                                    className={`w-full bg-slate-50 border rounded-xl px-4 py-3 focus:ring-4 focus:ring-[#091530]/10 focus:border-[#091530] transition-all outline-none text-sm resize-none ${formErrors.description ? 'border-red-300' : 'border-slate-200'}`}
                                    placeholder="Brief details about the event (optional)"
                                    value={formValues.description}
                                    onChange={(e) => setFormValues({ ...formValues, description: e.target.value })}
                                />
                                <div className="flex justify-between ml-1">
                                    {formErrors.description
                                        ? <p className="text-xs text-red-500">{formErrors.description}</p>
                                        : <span />}
                                    <p className="text-[10px] text-slate-400 font-semibold">{formValues.description.length}/500</p>
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-[11px] font-black uppercase text-slate-400 ml-1">Venue</label>
                                <input
                                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 focus:ring-4 focus:ring-[#091530]/10 focus:border-[#091530] transition-all outline-none text-sm"
                                    placeholder="e.g. Main Auditorium (optional)"
                                    value={formValues.venue}
                                    onChange={(e) => setFormValues({ ...formValues, venue: e.target.value })}
                                />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <label className="text-[11px] font-black uppercase text-slate-400 ml-1">
                                        Starts <span className="text-red-400">*</span>
                                    </label>
                                    <input
                                        required
                                        type="datetime-local"
                                        className={`w-full bg-slate-50 border rounded-xl px-4 py-3 focus:ring-4 focus:ring-[#091530]/10 focus:border-[#091530] transition-all outline-none text-sm ${formErrors.startDate ? 'border-red-300' : 'border-slate-200'}`}
                                        value={formValues.startDate}
                                        onChange={(e) => setFormValues({ ...formValues, startDate: e.target.value })}
                                    />
                                    {formErrors.startDate && <p className="text-xs text-red-500 ml-1">{formErrors.startDate}</p>}
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-[11px] font-black uppercase text-slate-400 ml-1">Ends</label>
                                    <input
                                        type="datetime-local"
                                        className={`w-full bg-slate-50 border rounded-xl px-4 py-3 focus:ring-4 focus:ring-[#091530]/10 focus:border-[#091530] transition-all outline-none text-sm ${formErrors.endDate ? 'border-red-300' : 'border-slate-200'}`}
                                        value={formValues.endDate}
                                        onChange={(e) => setFormValues({ ...formValues, endDate: e.target.value })}
                                    />
                                    {formErrors.endDate && <p className="text-xs text-red-500 ml-1">{formErrors.endDate}</p>}
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-[11px] font-black uppercase text-slate-400 ml-1">Thumbnail</label>
                                <div className="flex items-center gap-3">
                                    {(thumbnailFile || editingEvent?.thumbnailUrl) && (
                                        /* eslint-disable-next-line @next/next/no-img-element */
                                        <img
                                            src={thumbnailFile ? URL.createObjectURL(thumbnailFile) : editingEvent!.thumbnailUrl!}
                                            alt="Thumbnail preview"
                                            className="h-14 w-20 rounded-xl object-cover border border-slate-200 flex-shrink-0"
                                        />
                                    )}
                                    <input
                                        type="file"
                                        accept="image/jpeg,image/png,image/gif,image/webp"
                                        onChange={handleThumbnailChange}
                                        className={`w-full text-sm text-slate-500 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-slate-100 file:text-xs file:font-bold file:uppercase file:tracking-widest file:text-slate-600 hover:file:bg-slate-200 file:cursor-pointer bg-slate-50 border rounded-xl px-3 py-2 ${thumbnailError ? 'border-red-300' : 'border-slate-200'}`}
                                    />
                                </div>
                                {thumbnailError
                                    ? <p className="text-xs text-red-500 ml-1">{thumbnailError}</p>
                                    : <p className="text-[10px] text-slate-400 font-semibold ml-1">JPEG, PNG, GIF, or WEBP — max 5MB (optional)</p>}
                            </div>

                            <div className="pt-2">
                                <button
                                    type="submit"
                                    disabled={formLoading}
                                    className="w-full py-4 bg-[#091530] text-white rounded-xl font-black text-[12px] uppercase tracking-widest hover:bg-[#0d1f45] transition-all shadow-lg active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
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
                                    className="w-full mt-2 py-2 text-[10px] font-black text-slate-400 uppercase tracking-widest hover:text-slate-600 transition-colors disabled:opacity-50"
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
                    <div className="bg-white p-8 rounded-3xl w-full max-w-sm shadow-2xl text-center animate-in fade-in zoom-in-95 duration-200">
                        <div className="w-14 h-14 rounded-full bg-red-50 border border-red-100 flex items-center justify-center text-red-500 mx-auto mb-4">
                            <FontAwesomeIcon icon={faExclamationTriangle} />
                        </div>
                        <h3 className="text-lg font-black text-slate-900 mb-2">Delete Event?</h3>
                        <p className="text-sm text-slate-500 mb-6 leading-relaxed">
                            You are about to permanently delete{' '}
                            <span className="font-bold text-slate-700">&quot;{eventToDelete.title}&quot;</span>.
                            This action cannot be undone.
                        </p>
                        <div className="flex gap-3">
                            <button
                                onClick={() => setEventToDelete(null)}
                                disabled={deleteLoading}
                                className="flex-1 py-3 bg-slate-100 text-slate-600 rounded-xl font-bold text-xs uppercase tracking-widest hover:bg-slate-200 transition-colors disabled:opacity-50"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleDelete}
                                disabled={deleteLoading}
                                className="flex-1 py-3 bg-red-600 text-white rounded-xl font-bold text-xs uppercase tracking-widest hover:bg-red-700 transition-colors active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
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
    return (
        <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200/80 transition-all duration-300 hover:shadow-md hover:border-[#facc15]/50 hover:-translate-y-0.5 group">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">{title}</p>
            <p className="mt-3 text-3xl font-black text-[#091530] group-hover:text-[#facc15] transition-colors">
                {value.toLocaleString()}
            </p>
            <p className="mt-2 text-xs text-slate-500 leading-relaxed">{subtitle}</p>
        </div>
    );
}
