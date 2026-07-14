// Placeholder content for the public site sections that don't have backend
// endpoints yet (patron, personality of the week, opportunities, recent
// events, gallery, past executives, hero slides). TODO: replace each block
// with a real API fetch once the corresponding backend module exists.

export interface HeroSlide {
  url: string | null;
  caption: string;
}

export interface FeatureCard {
  icon: 'users' | 'graduation' | 'lightbulb' | 'zap';
  title: string;
  blurb: string;
}

export interface Opportunity {
  category: 'Scholarship' | 'Internship' | 'Graduate';
  title: string;
  blurb: string;
  deadline?: string;
  link?: string; // external application/details URL
}

export interface Spotlight {
  badge: string;
  name: string;
  title: string;
  paragraphs: string[];
  photoUrl: string | null;
}

export interface GalleryItem {
  caption: string;
  hue: number; // oklch hue for the placeholder tile
  imageUrl?: string; // real photo; when absent a striped placeholder renders
}

// Pixieset-style photo collections for the public /gallery pages
export interface GalleryPhoto {
  caption: string;
  /** Small AVIF rendition for the grid; absent on older/Drive photos. */
  thumbnailUrl?: string;
  imageUrl: string;
}

export interface GalleryCollectionSummary {
  title: string;
  slug: string;
  eventDate: string | null; // ISO date
  coverImageUrl: string | null;
  photoCount: number;
}

export interface GalleryCollection extends GalleryCollectionSummary {
  photos: GalleryPhoto[];
}

export interface ArchivedExecutive {
  name: string;
  role: string;
  photoUrl: string | null;
}

export const heroSlides: HeroSlide[] = [
  { url: null, caption: '[ photo: engineering week 2026 ]' },
  { url: null, caption: '[ photo: stem outreach at basic schools ]' },
];

export const featureCards: FeatureCard[] = [
  {
    icon: 'users',
    title: 'A growing community',
    blurb: 'Engineering students across every programme and level, organized under one association.',
  },
  {
    icon: 'graduation',
    title: 'Academic support',
    blurb: 'Tutorials, past questions, and mentorship that carry members through the toughest courses.',
  },
  {
    icon: 'lightbulb',
    title: 'Engineering Week',
    blurb: 'A yearly highlight of exhibitions, competitions, and talks from practicing engineers.',
  },
  {
    icon: 'zap',
    title: 'Alumni network',
    blurb: 'Graduates in energy, construction, and tech who open doors for the next generation.',
  },
];

export const opportunities: Opportunity[] = [
  {
    category: 'Scholarship',
    title: 'GNPC Foundation Scholarship',
    blurb: 'Full tuition support for continuing engineering students with strong academic standing.',
    deadline: 'Aug 30, 2026',
  },
  {
    category: 'Internship',
    title: 'VRA Engineering Internship',
    blurb: 'Eight-week vacation placement across generation and transmission sites.',
    deadline: 'Sep 15, 2026',
  },
  {
    category: 'Scholarship',
    title: 'GETFund Scholarship',
    blurb: 'Government-funded local tertiary scholarship for high-achieving students.',
    deadline: 'Oct 01, 2026',
  },
  {
    category: 'Internship',
    title: 'Bui Power Authority Vacation Training',
    blurb: 'Hands-on hydro and solar plant experience for level 300 students and above.',
    deadline: 'Sep 30, 2026',
  },
  {
    category: 'Graduate',
    title: 'Newmont Ghana Graduate Trainee',
    blurb: 'Two-year rotational programme for final-year and recently graduated engineers.',
    deadline: 'Nov 15, 2026',
  },
  {
    category: 'Scholarship',
    title: 'KGL Foundation STEM Grant',
    blurb: 'Support for student-led engineering projects with community impact.',
    deadline: 'Dec 01, 2026',
  },
];

export const patron: Spotlight = {
  badge: 'GESA Patron',
  name: 'Prof. Yaw Boateng',
  title: 'Patron, GESA-UENR — School of Engineering',
  paragraphs: [
    'Prof. Boateng has guided the association for over a decade, championing student research and industry placement across the School of Engineering.',
    'He serves on national engineering boards and mentors the executive body through every academic year.',
  ],
  photoUrl: null,
};

export const personality: Spotlight = {
  badge: 'Personality of the Week',
  name: 'Abena Serwaa',
  title: 'BSc. Computer Engineering — Level 300',
  paragraphs: [
    'Abena led the winning team at this year’s project expo with a low-cost water quality monitor, and volunteers as a peer tutor for circuit theory.',
  ],
  photoUrl: null,
};

// Events that have already happened — shown with a "Completed" chip until a
// past-events endpoint exists.
export const recentEvents = [
  {
    date: 'MAR 21',
    title: 'Engineering Week 2026',
    location: 'UENR Campus, Sunyani',
    thumbnailUrl: null,
    status: 'Completed',
  },
  {
    date: 'FEB 27',
    title: 'STEM Outreach — Basic Schools',
    location: 'Sunyani Municipality',
    thumbnailUrl: null,
    status: 'Completed',
  },
  {
    date: 'JAN 30',
    title: "Freshers' Akwaaba Night",
    location: 'Main Auditorium',
    thumbnailUrl: null,
    status: 'Completed',
  },
];

// Demo collection shown on /gallery while no real collections exist —
// stock photos standing in for event photography (Pixieset-style sample set).
const demoPhoto = (id: string, caption = '') => ({
  caption,
  imageUrl: `https://images.unsplash.com/photo-${id}?q=80&w=1600&auto=format&fit=crop`,
});

export const demoGalleryCollections: GalleryCollection[] = [
  {
    title: 'GESA Launching',
    slug: 'gesa-launching',
    eventDate: '2026-07-15',
    coverImageUrl:
      'https://images.unsplash.com/photo-1465146344425-f00d5f5c8f07?q=80&w=1600&auto=format&fit=crop',
    photoCount: 21,
    photos: [
      demoPhoto('1465146344425-f00d5f5c8f07'),
      demoPhoto('1526047932273-341f2a7631f9'),
      demoPhoto('1513475382585-d06e58bcb0e0'),
      demoPhoto('1490750967868-88aa4486c946'),
      demoPhoto('1524758631624-e2822e304c36'),
      demoPhoto('1469334031218-e382a71b716b'),
      demoPhoto('1508615039623-a25605d2b022'),
      demoPhoto('1416879595882-3373a0480b5b'),
      demoPhoto('1462143338528-eca9936a4d09'),
      demoPhoto('1490481651871-ab68de25d43d'),
      demoPhoto('1445205170230-053b83016050'),
      demoPhoto('1487412947147-5cebf100ffc2'),
      demoPhoto('1493663284031-b7e3aefcae8e'),
      demoPhoto('1494438639946-1ebd1d20bf85'),
      demoPhoto('1452457807411-4979b707c5be'),
      demoPhoto('1471943311424-646960669fbc'),
      demoPhoto('1481349518771-20055b2a7b24'),
      demoPhoto('1490077476659-095159692ab5'),
      demoPhoto('1526401485004-46910ecc8e51'),
      demoPhoto('1499002238440-d264edd596ec'),
      demoPhoto('1518050346340-aa2ec3bb424b'),
    ],
  },
];

export const galleryItems: GalleryItem[] = [
  { caption: '[ photo: engineering week ]', hue: 20 },
  { caption: '[ photo: project expo ]', hue: 85 },
  { caption: '[ photo: stem outreach ]', hue: 150 },
  { caption: '[ photo: dinner night ]', hue: 20 },
  { caption: '[ photo: lab session ]', hue: 85 },
  { caption: '[ photo: sports day ]', hue: 150 },
  { caption: '[ photo: matriculation ]', hue: 85 },
  { caption: '[ photo: hackathon ]', hue: 20 },
  { caption: '[ photo: excursion ]', hue: 150 },
];

// Past administrations, keyed by academic year. The current year is fetched
// live from /executives?current=true; these become real once executives are
// queryable by academic year.
export const pastExecutives: Record<string, ArchivedExecutive[]> = {
  '2024/2025': [
    { name: 'Kwabena Osei', role: 'President', photoUrl: null },
    { name: 'Efua Mansa', role: 'Vice President', photoUrl: null },
    { name: 'Yaw Darko', role: 'General Secretary', photoUrl: null },
    { name: 'Akosua Nyame', role: 'Financial Secretary', photoUrl: null },
    { name: 'Kofi Adjei', role: 'Organizing Secretary', photoUrl: null },
    { name: 'Adwoa Baah', role: "Women's Commissioner", photoUrl: null },
  ],
  '2023/2024': [
    { name: 'Nana Yaw Antwi', role: 'President', photoUrl: null },
    { name: 'Ama Konadu', role: 'Vice President', photoUrl: null },
    { name: 'Kwame Boadu', role: 'General Secretary', photoUrl: null },
    { name: 'Esi Dadzie', role: 'Financial Secretary', photoUrl: null },
    { name: 'Kojo Frimpong', role: 'Organizing Secretary', photoUrl: null },
    { name: 'Abenaa Pokuaa', role: "Women's Commissioner", photoUrl: null },
  ],
};

// Fallback list for the announcements page while the database is empty.
export const dummyAnnouncements = [
  { date: 'JUL 08, 2026', text: 'Dues payment portal for the 2026/2027 academic year opens August 1st.' },
  { date: 'JUN 24, 2026', text: 'Engineering Week planning committee — volunteer sign-ups are now open.' },
  { date: 'JUN 10, 2026', text: 'New executive administration sworn in for the 2026/2027 academic year.' },
  { date: 'MAY 28, 2026', text: 'Project expo submissions close June 20th. Submit your abstracts early.' },
  { date: 'MAY 12, 2026', text: 'GESA study rooms now open till 10pm during the examination period.' },
  { date: 'APR 30, 2026', text: 'Congratulations to our hackathon team for placing 2nd nationally.' },
];
