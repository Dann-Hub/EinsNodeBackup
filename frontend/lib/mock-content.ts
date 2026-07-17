// Central mock content for the redesigned public pages.
//
// The public pages are intentionally NOT wired to the backend yet — several
// endpoints they need don't exist (blog listing, per-collection photo counts,
// newsletter, past events by year, …). Every page imports from this module
// instead of lib/public-api.ts; when the backend gaps are filled, swap the
// imports back and delete the corresponding block here.
//
// Names, titles, and dates are seeded from the real development database
// (Announcement, Event, Spotlight, Executive, BlogPost tables) so the mock
// content matches what admins actually enter.

const unsplash = (id: string, w = 1600) =>
  `https://images.unsplash.com/photo-${id}?q=80&w=${w}&auto=format&fit=crop`;

// ---------------------------------------------------------------- hero

export interface HeroSlide {
  url: string | null;
  caption: string;
}

export const heroSlides: HeroSlide[] = [
  { url: unsplash('1531482615713-2afd69097998', 2000), caption: 'GHIE Week celebration' },
  { url: unsplash('1581092160562-40aa08e78837', 2000), caption: 'Laboratory session' },
  { url: unsplash('1523240795612-9a054b0db644', 2000), caption: 'Project team at work' },
];

// ---------------------------------------------------------------- spotlights

export interface Spotlight {
  badge: string;
  name: string;
  nameSuffix?: string; // gold-tinted suffix, e.g. "(FGhIE)"
  title: string;
  paragraphs: string[];
  // Full-length message (patron); when present the spotlight links to /patrons-message.
  messageParagraphs?: string[];
  photoUrl: string | null;
}

export const personality: Spotlight = {
  badge: 'Personality of the Week',
  name: 'Daniel Osei Boateng',
  title: 'Electrical / Software Engineer',
  paragraphs: [
    'Results-oriented professional with a strong foundation in Electrical/Electronic Engineering, holding a BSc in the field, complemented by experience in Systems Management.',
    'A Certified AWS Cloud Practitioner with a focus on Python-driven automation, seeking to leverage leadership experience and technical versatility to contribute to forward-thinking engineering projects.',
  ],
  photoUrl: unsplash('1507003211169-0a1dd7228f2d', 800),
};

export const patron: Spotlight = {
  badge: 'GESA Patron',
  name: 'Ing. Prof. Emmanuel Kwasi Nyantakyi',
  nameSuffix: '(FGhIE)',
  title: 'Ag. Patron — Dean, School of Engineering',
  paragraphs: [
    "A steady hand behind the association's growth, championing the standards, mentorship, and industry links that define engineering education at UENR.",
  ],
  messageParagraphs: [
    'Dear members of the Ghana Engineering Students’ Association, it is a privilege to serve as your patron. Every academic year I watch this association turn ambition into competence — in the laboratory, on the field, and in the communities we serve around Sunyani.',
    'Engineering is, at its heart, a discipline of service. The bridges, grids, and systems you will one day design exist for people. I encourage you to carry that conviction through every course, every internship, and every project the association undertakes.',
    'To the executive body: lead with humility and account for every pesewa entrusted to you. To every member: pay your dues, attend the symposia, volunteer for outreach — the association returns what you invest in it, many times over.',
    'The School of Engineering stands behind you. My door remains open to any student who seeks guidance, and I look forward to another year of excellence together.',
  ],
  photoUrl: unsplash('1560250097-0b93528c311a', 800),
};

// ---------------------------------------------------------------- announcements

export interface Announcement {
  date: string;
  text: string;
}

export const announcements: Announcement[] = [
  { date: 'JUL 10, 2026', text: 'Scholarship applications for the 2026/27 academic year now open' },
  { date: 'JUL 10, 2026', text: 'Call for papers: 2026 National Symposium' },
  { date: 'JUL 10, 2026', text: 'New CE credit requirements effective Jan 2027' },
  { date: 'JUL 10, 2026', text: 'AGM registration now open for all chartered members' },
  { date: 'JUN 24, 2026', text: 'Engineering Week planning committee — volunteer sign-ups are now open' },
  { date: 'JUN 10, 2026', text: 'New executive administration sworn in for the 2026/2027 academic year' },
];

// ---------------------------------------------------------------- events

export interface EventItem {
  date: string; // "AUG 14"
  title: string;
  location: string;
  thumbnailUrl: string | null;
  status?: 'Completed';
}

export const upcomingEvents: EventItem[] = [
  {
    date: 'AUG 14',
    title: 'National Engineering Symposium',
    location: 'Accra International Conference Centre',
    thumbnailUrl: unsplash('1540575467063-178a50c2df87'),
  },
  {
    date: 'SEP 03',
    title: 'Kumasi Chapter Networking Evening',
    location: 'KNUST Engineering Auditorium',
    thumbnailUrl: unsplash('1515187029135-18ee286d815b'),
  },
  {
    date: 'OCT 21',
    title: 'Annual General Meeting',
    location: 'GESA Head Office, Accra',
    thumbnailUrl: unsplash('1431540015161-0bf868a2d407'),
  },
  {
    date: 'NOV 05',
    title: 'Industry Career Fair',
    location: 'UENR Sunyani Campus',
    thumbnailUrl: unsplash('1521737604893-d14cc237f11d'),
  },
];

export const recentEvents: EventItem[] = [
  {
    date: 'MAR 21',
    title: 'Engineering Week 2026',
    location: 'UENR Campus, Sunyani',
    thumbnailUrl: unsplash('1492684223066-81342ee5ff30'),
    status: 'Completed',
  },
  {
    date: 'FEB 27',
    title: 'STEM Outreach — Basic Schools',
    location: 'Sunyani Municipality',
    thumbnailUrl: unsplash('1503676260728-1c00da094a0b'),
    status: 'Completed',
  },
  {
    date: 'JAN 30',
    title: "Freshers' Akwaaba Night",
    location: 'Main Auditorium',
    thumbnailUrl: unsplash('1511795409834-ef04bbd61622'),
    status: 'Completed',
  },
];

// Richer event records for the /events page (category, excerpt, filters).
export interface EventDetail {
  category: string;
  completed: boolean;
  title: string;
  day: string; // "04"
  mon: string; // "Mar"
  date: string; // "March 4, 2026"
  excerpt: string;
  imageUrl: string | null;
  location: string;
}

export const eventStats = { thisYear: 14, upcoming: 3 };

export const allEvents: EventDetail[] = [
  {
    category: 'Conference',
    completed: false,
    title: 'National Engineering Symposium',
    day: '14',
    mon: 'Aug',
    date: 'August 14, 2026',
    excerpt: 'Industry leaders and students convene at the Accra International Conference Centre.',
    imageUrl: unsplash('1540575467063-178a50c2df87'),
    location: 'Accra International Conference Centre',
  },
  {
    category: 'Social',
    completed: false,
    title: 'Kumasi Chapter Networking Evening',
    day: '03',
    mon: 'Sep',
    date: 'September 3, 2026',
    excerpt: 'An evening of connections with practicing engineers and alumni across the region.',
    imageUrl: unsplash('1515187029135-18ee286d815b'),
    location: 'KNUST Engineering Auditorium',
  },
  {
    category: 'Ceremony',
    completed: false,
    title: 'Annual General Meeting',
    day: '21',
    mon: 'Oct',
    date: 'October 21, 2026',
    excerpt: 'Reports, elections, and the direction of the association for the year ahead.',
    imageUrl: unsplash('1431540015161-0bf868a2d407'),
    location: 'GESA Head Office, Accra',
  },
  {
    category: 'Symposium',
    completed: true,
    title: 'Engineering Week 2026',
    day: '21',
    mon: 'Mar',
    date: 'March 21, 2026',
    excerpt: 'Exhibitions, competitions, and talks from practicing engineers — the yearly highlight.',
    imageUrl: unsplash('1492684223066-81342ee5ff30'),
    location: 'UENR Campus, Sunyani',
  },
  {
    category: 'Outreach',
    completed: true,
    title: 'STEM Outreach — Basic Schools',
    day: '27',
    mon: 'Feb',
    date: 'February 27, 2026',
    excerpt: "The heart behind the outreach — walking into classrooms across five schools this year.",
    imageUrl: unsplash('1503676260728-1c00da094a0b'),
    location: 'Sunyani Municipality',
  },
  {
    category: 'Workshop',
    completed: true,
    title: 'GESA Research & Innovation Day',
    day: '28',
    mon: 'Feb',
    date: 'February 28, 2026',
    excerpt: "Unlock your research potential with hands-on AI & tools mastery. Empowering tomorrow's engineers.",
    imageUrl: unsplash('1522202176988-66273c2fd55f'),
    location: 'Engineering Block, UENR',
  },
  {
    category: 'Social',
    completed: true,
    title: "Freshers' Akwaaba Night",
    day: '30',
    mon: 'Jan',
    date: 'January 30, 2026',
    excerpt: 'Freshers, this was your moment. Games, fun, competition, vibes, laughter, memories.',
    imageUrl: unsplash('1511795409834-ef04bbd61622'),
    location: 'Main Auditorium',
  },
  {
    category: 'Summit',
    completed: true,
    title: 'The GESA Leadership Summit',
    day: '06',
    mon: 'Feb',
    date: 'February 6, 2026',
    excerpt: 'The leadership conference & development workshop brought speakers and members together.',
    imageUrl: unsplash('1475721027785-f74eccf877e2'),
    location: 'Conference Room B, UENR',
  },
  {
    category: 'Symposium',
    completed: true,
    title: 'Safety Symposium 2025',
    day: '30',
    mon: 'Jul',
    date: 'July 30, 2025',
    excerpt: 'Experts and participants discussed safety awareness, risk management, and best practices.',
    imageUrl: unsplash('1544717302-de2939b7ef71'),
    location: 'Main Auditorium',
  },
];

// ---------------------------------------------------------------- blog

export type BlogBlock =
  | { type: 'p'; text: string }
  | { type: 'h2'; text: string }
  | { type: 'quote'; text: string };

// Shape the public blog pages render — matches what GET /blog/published
// returns (content is a Plate document). Mock posts are converted into this
// via blogPostsAsPublic below.
export interface PublicBlogPost {
  slug: string;
  tag: string;
  title: string;
  excerpt: string;
  author: string;
  date: string; // "June 15, 2026"
  readMins: number;
  coverUrl: string | null;
  /** Smaller cover rendition for listing cards; falls back to coverUrl. */
  coverThumbUrl: string | null;
  /** Hand-picked /blog hero; the page falls back to the latest post. */
  featured?: boolean;
  content: unknown[]; // Plate Value
}

export interface BlogPost {
  slug: string;
  tag: string;
  title: string;
  excerpt: string;
  author: string;
  date: string; // "June 15, 2026"
  readMins: number;
  coverUrl: string;
  content: BlogBlock[];
}

export const blogPosts: BlogPost[] = [
  {
    slug: 'mastering-your-semester-a-students-guide-to-goal-setting',
    tag: 'Study Skills',
    title: '5 Things Every Student Must Know About Goals',
    excerpt:
      'Goal setting is the difference between a semester that happens to you and one you direct. Here are the five principles that actually move the needle.',
    author: 'Christabel Ayiku',
    date: 'June 15, 2026',
    readMins: 6,
    coverUrl: unsplash('1455390582262-044cdead277a'),
    content: [
      {
        type: 'p',
        text: 'Every semester starts the same way: fresh notebooks, good intentions, and a promise that this time will be different. By week six, most of those promises have quietly dissolved into deadlines and group-work chaos. The difference between students who finish strong and those who merely finish is rarely talent — it is how they set and hold their goals.',
      },
      { type: 'h2', text: '1. A goal without a date is a wish' },
      {
        type: 'p',
        text: 'Deciding to "do better in Circuit Theory" commits you to nothing. Deciding to "solve twenty past questions before the mid-semester exam on October 14th" commits you to a schedule. Attach a date to every goal, then work backwards from it — the date is what turns intention into a plan.',
      },
      { type: 'h2', text: '2. Write them where you will see them' },
      {
        type: 'p',
        text: 'A goal that lives only in your head competes with everything else in your head. Put your semester goals on the first page of your jotter, your phone lock screen, or the wall above your desk. Review beats recall.',
      },
      { type: 'h2', text: '3. Small and boring beats big and thrilling' },
      {
        type: 'p',
        text: 'The students who top the class are usually not doing anything dramatic. They are doing unremarkable things — two hours of focused revision, one tutorial sheet, one lab write-up — with remarkable consistency. Set goals small enough to hit on a bad week.',
      },
      { type: 'h2', text: '4. Track the inputs, not just the outputs' },
      {
        type: 'p',
        text: 'You cannot directly control your GPA, but you can control study hours, questions attempted, and lectures attended. Make your goals about the inputs and the outputs tend to take care of themselves.',
      },
      { type: 'h2', text: '5. Tell somebody' },
      {
        type: 'p',
        text: 'A goal shared with a course mate, a study group, or a mentor gains a witness — and witnesses create accountability. GESA study groups exist for exactly this reason; use them.',
      },
      {
        type: 'quote',
        text: 'A goal without a plan is just a wish; a plan without a date is just a draft.',
      },
      {
        type: 'p',
        text: 'Start this week: pick one course, set one dated, input-based goal, write it somewhere visible, and tell one person. That is the whole method — the rest is repetition.',
      },
    ],
  },
  {
    slug: 'four-time-management-tools-every-student-needs',
    tag: 'Productivity',
    title: 'Four Time Management Tools Every Student Needs',
    excerpt:
      'Engineering timetables are brutal. These four simple tools — none of which require an app — will hand you back hours every week.',
    author: 'Christabel Ayiku',
    date: 'June 15, 2026',
    readMins: 5,
    coverUrl: unsplash('1484480974693-6ca0a78fb36b'),
    content: [
      {
        type: 'p',
        text: 'Between lectures, labs, tutorials, and the occasional attempt at a social life, an engineering student’s week fills itself. Time management is not about squeezing more in — it is about deciding, in advance, what the hours are for.',
      },
      { type: 'h2', text: 'The weekly block plan' },
      {
        type: 'p',
        text: 'On Sunday evening, sketch your week as blocks: lectures and labs first (they are fixed), then study blocks, then everything else. A block plan takes fifteen minutes and eliminates the daily "what should I do now?" tax.',
      },
      { type: 'h2', text: 'The two-list method' },
      {
        type: 'p',
        text: 'Keep two lists: one for today (never more than five items) and one for everything else. The everything-else list keeps your head clear; the today list keeps your hands busy. Move items between them once a day, not continuously.',
      },
      { type: 'h2', text: 'The 50/10 cycle' },
      {
        type: 'p',
        text: 'Fifty minutes of focused work, ten minutes fully off. Phones outside the fifty. Most students discover they were previously doing about twenty real minutes of work per hour — the cycle roughly doubles that.',
      },
      { type: 'h2', text: 'The hard-stop bedtime' },
      {
        type: 'p',
        text: 'The least glamorous tool is the most powerful. A fixed lights-out time forces prioritization all day and protects the sleep your memory consolidation depends on. All-nighters borrow marks from tomorrow to pay for yesterday.',
      },
    ],
  },
  {
    slug: 'empowering-future-leaders-with-gesa-uenr',
    tag: 'About GESA',
    title: 'Empowering Future Leaders with GESA-UENR',
    excerpt:
      'What the association actually does behind the scenes — and how to get more out of your membership than a dues receipt.',
    author: 'GESA Editorial',
    date: 'May 28, 2026',
    readMins: 4,
    coverUrl: unsplash('1522202176988-66273c2fd55f'),
    content: [
      {
        type: 'p',
        text: 'Most members meet GESA twice a year: once when dues are collected and once during Engineering Week. But the association runs all year — and the students who engage with it graduate with far more than a certificate.',
      },
      { type: 'h2', text: 'More than dues and events' },
      {
        type: 'p',
        text: 'GESA-UENR negotiates industrial visits, maintains a past-questions bank, runs tutorial groups for the hardest courses, and connects members to alumni working across energy, construction, and technology. Every one of these is free to paid-up members.',
      },
      { type: 'h2', text: 'Leadership is a training ground' },
      {
        type: 'p',
        text: 'Serving on a committee — publicity, welfare, organizing — is the cheapest leadership training you will ever get. Employers consistently rank it above GPA differences of a few points. Elections happen every year; committees take volunteers every semester.',
      },
      {
        type: 'quote',
        text: 'The association is not the executives. It is every member who shows up.',
      },
      {
        type: 'p',
        text: 'If you have paid your dues, you have a seat. Come and use it: the next general meeting is open to every member, and the committees are recruiting now.',
      },
    ],
  },
  {
    slug: 'the-ghana-engineering-students-association',
    tag: 'About GESA',
    title: "The Ghana Engineering Students' Association",
    excerpt:
      'A short history of GESA — where the association came from, what it stands for, and where the UENR chapter is heading.',
    author: 'GESA Editorial',
    date: 'December 31, 2025',
    readMins: 3,
    coverUrl: unsplash('1523580494863-6f3031224c94'),
    content: [
      {
        type: 'p',
        text: "The Ghana Engineering Students' Association exists to organize engineering students under one voice — for standards, for welfare, and for the professional pipeline that carries a student from the lecture hall to chartered practice.",
      },
      { type: 'h2', text: 'The UENR chapter' },
      {
        type: 'p',
        text: 'At the University of Energy and Natural Resources, GESA represents every programme in the School of Engineering. The chapter runs Engineering Week, STEM outreach to basic schools in the Sunyani municipality, and a growing mentorship network of alumni.',
      },
      { type: 'h2', text: 'What membership means' },
      {
        type: 'p',
        text: 'Membership is the association’s only source of independence. Dues fund the tutorials, the outreach, the week — and membership records follow you: a paid-up history with GESA is recognized when you later register with the professional bodies.',
      },
    ],
  },
];

blogPosts.push(
  {
    slug: 'from-general-arts-to-engineering-valedictorian',
    tag: 'Student Story',
    title: 'From General Arts to Engineering Valedictorian: Finding Balance & Purpose',
    excerpt:
      'He entered with a General Arts background and left with the highest CWA in his class. A story about starting behind and finishing ahead.',
    author: 'Opoku-Ware Otuo Serebour',
    date: 'December 27, 2025',
    readMins: 7,
    coverUrl: unsplash('1541339907198-e08756dedf3f'),
    content: [
      {
        type: 'p',
        text: 'Nobody expected the quiet student from a General Arts background to top an engineering class. Least of all him. This is the story of how structure, humility, and a stubborn refusal to skip fundamentals turned a shaky first year into a valedictorian finish.',
      },
      { type: 'h2', text: 'Starting from behind' },
      {
        type: 'p',
        text: 'While classmates revised calculus, he was meeting it for the first time. The gap was real — and pretending otherwise would have been fatal. He spent his first semester on remedial mathematics before touching a single engineering course seriously.',
      },
      { type: 'quote', text: 'You cannot shortcut fundamentals. You can only delay paying for them.' },
      { type: 'h2', text: 'The turnaround' },
      {
        type: 'p',
        text: 'By second year the compounding began: every new course stood on a foundation that was finally solid. He credits three habits — attending every single lecture, solving past questions weekly rather than in exam season, and teaching struggling course mates, which forced real understanding.',
      },
      {
        type: 'p',
        text: 'Balance mattered too: church on Sunday, football on Wednesday, and a hard rule against studying past midnight. Purpose, he says, is what keeps discipline from becoming misery.',
      },
    ],
  },
  {
    slug: 'campus-life-in-brief-a-simple-guide',
    tag: 'Campus Life',
    title: 'Campus Life, In Brief: A Surprisingly Simple Guide That Actually Works',
    excerpt:
      'Everything a fresher needs to know about surviving — and enjoying — life on campus, from someone who learned it the slow way.',
    author: 'Quainoo Theophilus Adomako',
    date: 'December 25, 2025',
    readMins: 5,
    coverUrl: unsplash('1523050854058-8df90110c9f1'),
    content: [
      {
        type: 'p',
        text: 'Campus life gets romanticized and dramatized in equal measure. The truth is simpler: it is a few years of unusual freedom, and what you do with the freedom is the whole game.',
      },
      { type: 'h2', text: 'Find your places early' },
      {
        type: 'p',
        text: 'A study spot, a food spot, a quiet spot. Students who settle these in the first month waste far less time deciding where to be. Routine is not boring — it is the scaffolding that makes the interesting things possible.',
      },
      { type: 'h2', text: 'Join one thing properly' },
      {
        type: 'p',
        text: 'Not five things loosely — one thing properly. An association, a team, a fellowship. Depth beats breadth for friendships and for the skills that show up later on your CV. GESA is, naturally, our recommendation.',
      },
      { type: 'h2', text: 'Money: the boring rules work' },
      {
        type: 'p',
        text: 'Budget on the first day allowance arrives, cook more than you buy, and never lend what you cannot lose. Every senior student will tell you the same three rules; the wise ones learned them cheaply.',
      },
    ],
  },
);

// Mock posts in the public/API shape (content as Plate nodes), used as the
// fallback while the backend is unreachable or the table is empty.
export const blogPostsAsPublic: PublicBlogPost[] = blogPosts.map((post) => ({
  slug: post.slug,
  tag: post.tag,
  title: post.title,
  excerpt: post.excerpt,
  author: post.author,
  date: post.date,
  readMins: post.readMins,
  coverUrl: post.coverUrl,
  coverThumbUrl: post.coverUrl.replace('w=1600', 'w=800'),
  content: post.content.map((b) => ({
    type: b.type === 'quote' ? 'blockquote' : b.type,
    children: [{ text: b.text }],
  })),
}));

// ---------------------------------------------------------------- opportunities

export type OpportunityCategory = 'Scholarship' | 'Internship' | 'Graduate' | 'Grant';

export interface Opportunity {
  category: OpportunityCategory;
  title: string;
  org?: string;
  blurb: string;
  deadline?: string;
  link?: string;
}

export const opportunities: Opportunity[] = [
  {
    category: 'Scholarship',
    title: 'GNPC Foundation Scholarship',
    org: 'GNPC Foundation',
    blurb: 'Full tuition support for continuing engineering students with strong academic standing.',
    deadline: 'Aug 30, 2026',
  },
  {
    category: 'Internship',
    title: 'VRA Engineering Internship',
    org: 'Volta River Authority',
    blurb: 'Eight-week vacation placement across generation and transmission sites.',
    deadline: 'Sep 15, 2026',
  },
  {
    category: 'Scholarship',
    title: 'GETFund Scholarship',
    org: 'Government of Ghana',
    blurb: 'Government-funded local tertiary scholarship for high-achieving students.',
    deadline: 'Oct 01, 2026',
  },
  {
    category: 'Internship',
    title: 'Bui Power Authority Vacation Training',
    org: 'Bui Power Authority',
    blurb: 'Hands-on hydro and solar plant experience for level 300 students and above.',
    deadline: 'Sep 30, 2026',
  },
  {
    category: 'Graduate',
    title: 'Newmont Ghana Graduate Trainee',
    org: 'Newmont Ghana',
    blurb: 'Two-year rotational programme for final-year and recently graduated engineers.',
    deadline: 'Nov 15, 2026',
  },
  {
    category: 'Grant',
    title: 'KGL Foundation STEM Grant',
    org: 'KGL Foundation',
    blurb: 'Support for student-led engineering projects with community impact.',
    deadline: 'Dec 01, 2026',
  },
];

// ---------------------------------------------------------------- executives

export interface Leader {
  id: string;
  name: string;
  role: string;
  program?: string;
  photoUrl: string | null;
}

export const leadership: Leader[] = [
  { id: 'l1', name: 'Rabby Ofori Gyimah', role: 'President', program: 'Computer Eng.', photoUrl: unsplash('1472099645785-5658abf4ff4e', 800) },
  { id: 'l2', name: 'Kwame Owusu', role: 'Vice President', program: 'Civil Eng.', photoUrl: unsplash('1500648767791-00dcc994a43e', 800) },
  { id: 'l3', name: 'Abena Mensima', role: 'General Secretary', program: 'Chemical Eng.', photoUrl: unsplash('1438761681033-6461ffad8d80', 800) },
  { id: 'l4', name: 'Ama Serwaa', role: 'Treasurer', program: 'Renewable Energy Eng.', photoUrl: unsplash('1544005313-94ddf0286df2', 800) },
  { id: 'l5', name: 'Kojo Antwi', role: 'Organizing Secretary', program: 'Mechanical Eng.', photoUrl: unsplash('1506794778202-cad84cf45f1d', 800) },
  { id: 'l6', name: 'Yaw Boadu', role: 'Public Relations Officer', program: 'Electrical Eng.', photoUrl: unsplash('1519085360753-af0119f7cbe7', 800) },
  { id: 'l7', name: 'Efua Danso', role: 'Financial Secretary', program: 'Materials Eng.', photoUrl: unsplash('1534528741775-53994a69daeb', 800) },
  { id: 'l8', name: "Adjoa Owusuaa", role: "Women's Commissioner", program: 'Environmental Eng.', photoUrl: unsplash('1489424731084-a5d8b219a5bb', 800) },
];

export interface ArchivedExecutive {
  name: string;
  role: string;
  program?: string;
  photoUrl: string | null;
  linkedinUrl?: string;
  xUrl?: string;
}

export const currentExecutiveYear = '2025/2026';

export const executivesByYear: Record<string, ArchivedExecutive[]> = {
  [currentExecutiveYear]: leadership,
  '2024/2025': [
    { name: 'Kwabena Osei', role: 'President', program: 'Mechanical Eng.', photoUrl: unsplash('1463453091185-61582044d556', 800) },
    { name: 'Efua Mansa', role: 'Vice President', program: 'Chemical Eng.', photoUrl: unsplash('1573497019940-1c28c88b4f3e', 800) },
    { name: 'Yaw Darko', role: 'General Secretary', program: 'Civil Eng.', photoUrl: unsplash('1519244703995-f4e0f30006d5', 800) },
    { name: 'Akosua Nyame', role: 'Financial Secretary', program: 'Electrical Eng.', photoUrl: unsplash('1573496359142-b8d87734a5a2', 800) },
    { name: 'Kofi Adjei', role: 'Organizing Secretary', program: 'Computer Eng.', photoUrl: unsplash('1506277886164-e25aa3f4ef7f', 800) },
    { name: 'Adwoa Baah', role: "Women's Commissioner", program: 'Environmental Eng.', photoUrl: unsplash('1494790108377-be9c29b29330', 800) },
  ],
  '2023/2024': [
    { name: 'Nana Yaw Antwi', role: 'President', program: 'Civil Eng.', photoUrl: unsplash('1521119989659-a83eee488004', 800) },
    { name: 'Ama Konadu', role: 'Vice President', program: 'Renewable Energy Eng.', photoUrl: unsplash('1580489944761-15a19d654956', 800) },
    { name: 'Kwame Boadu', role: 'General Secretary', program: 'Mechanical Eng.', photoUrl: unsplash('1590086782957-93c06ef21604', 800) },
    { name: 'Esi Dadzie', role: 'Financial Secretary', program: 'Chemical Eng.', photoUrl: unsplash('1517841905240-472988babdf9', 800) },
    { name: 'Kojo Frimpong', role: 'Organizing Secretary', program: 'Electrical Eng.', photoUrl: unsplash('1507591064344-4c6ce005b128', 800) },
    { name: 'Abenaa Pokuaa', role: "Women's Commissioner", program: 'Materials Eng.', photoUrl: unsplash('1508214751196-bcfd4ca60f91', 800) },
  ],
};

// ---------------------------------------------------------------- gallery

export interface GalleryPhoto {
  caption: string;
  imageUrl: string;
  /** Smaller rendition for grid thumbnails; grid falls back to imageUrl. */
  thumbnailUrl?: string;
}

export type GalleryCategory = 'Events' | 'Outreach' | 'Socials' | 'Ceremonies';

export interface GalleryCollection {
  title: string;
  slug: string;
  category: GalleryCategory;
  eventDate: string | null; // "July 12, 2026"
  shortDate: string; // "Jul 2026"
  coverImageUrl: string;
  photoCount: number;
  photos: GalleryPhoto[];
}

const collectionPhotos = (ids: string[]): GalleryPhoto[] =>
  ids.map((id) => ({ caption: '', imageUrl: unsplash(id) }));

export const galleryCollections: GalleryCollection[] = [
  {
    title: 'Career Fair',
    slug: 'career-fair',
    category: 'Events',
    eventDate: 'November 8, 2025',
    shortDate: 'Nov 2025',
    coverImageUrl: unsplash('1521737604893-d14cc237f11d'),
    photoCount: 440,
    photos: collectionPhotos([
      '1521737604893-d14cc237f11d',
      '1515187029135-18ee286d815b',
      '1556761175-5973dc0f32e7',
      '1543269865-cbf427effbad',
      '1524178232363-1fb2b075b655',
      '1531482615713-2afd69097998',
      '1522202176988-66273c2fd55f',
      '1517048676732-d65bc937f952',
      '1557804506-669a67965ba0',
      '1552664730-d307ca884978',
      '1531545514256-b1400bc00f31',
      '1521791136064-7986c2920216',
    ]),
  },
  {
    title: 'Dinner & Handing Over',
    slug: 'dinner-handing-over',
    category: 'Ceremonies',
    eventDate: 'June 6, 2026',
    shortDate: 'Jun 2026',
    coverImageUrl: unsplash('1511795409834-ef04bbd61622'),
    photoCount: 86,
    photos: collectionPhotos([
      '1511795409834-ef04bbd61622',
      '1519671482749-fd09be7ccebf',
      '1470337458703-46ad1756a187',
      '1414235077428-338989a2e8c0',
      '1529543544282-ea669407fca3',
      '1478147427282-58a87a120781',
      '1467810563316-b5476525c0f9',
      '1505236858219-8359eb29e329',
    ]),
  },
  {
    title: 'Engineering Week Quiz Day 2024',
    slug: 'engineering-week-quiz-day-2024',
    category: 'Events',
    eventDate: 'March 20, 2024',
    shortDate: 'Mar 2024',
    coverImageUrl: unsplash('1503676260728-1c00da094a0b'),
    photoCount: 111,
    photos: collectionPhotos([
      '1503676260728-1c00da094a0b',
      '1509062522246-3755977927d7',
      '1427504494785-3a9ca7044f45',
      '1523240795612-9a054b0db644',
      '1571260899304-425eee4c7efc',
      '1522661067900-ab829854a57f',
      '1580582932707-520aed937b7b',
      '1588072432836-e10032774350',
    ]),
  },
  {
    title: 'Graduate School Dinner',
    slug: 'graduate-school-dinner',
    category: 'Socials',
    eventDate: 'July 12, 2026',
    shortDate: 'Jul 2026',
    coverImageUrl: unsplash('1523580494863-6f3031224c94'),
    photoCount: 266,
    photos: collectionPhotos([
      '1523580494863-6f3031224c94',
      '1541339907198-e08756dedf3f',
      '1627556704290-2b1f5853ff78',
      '1564981797816-1043664bf78d',
      '1465146344425-f00d5f5c8f07',
      '1526047932273-341f2a7631f9',
      '1513475382585-d06e58bcb0e0',
      '1490750967868-88aa4486c946',
    ]),
  },
  {
    title: 'STEM Outreach — Basic Schools',
    slug: 'stem-outreach-basic-schools',
    category: 'Outreach',
    eventDate: 'February 27, 2026',
    shortDate: 'Feb 2026',
    coverImageUrl: unsplash('1503676260728-1c00da094a0b'),
    photoCount: 88,
    photos: collectionPhotos([
      '1503676260728-1c00da094a0b',
      '1509062522246-3755977927d7',
      '1497486751825-1233686d5d80',
      '1503428593586-e225b39bddfe',
      '1577896851231-70ef18881754',
      '1580582932707-520aed937b7b',
    ]),
  },
  {
    title: 'Freshers Akwaaba 26',
    slug: 'freshers-akwaaba-26',
    category: 'Socials',
    eventDate: 'January 12, 2026',
    shortDate: 'Jan 2026',
    coverImageUrl: unsplash('1492684223066-81342ee5ff30'),
    photoCount: 167,
    photos: collectionPhotos([
      '1492684223066-81342ee5ff30',
      '1524368535928-5b5e00ddc76b',
      '1470229722913-7c0e2dbbafd3',
      '1429962714451-bb934ecdc4ec',
      '1501281668745-f7f57925c3b4',
      '1533174072545-7a4b6ad7a6c3',
      '1540039155733-5bb30b53aa14',
      '1516450360452-9312f5e86fc7',
    ]),
  },
];
