import { buildSimulatedSlideActivity } from '../services/driveTrackerService';
import type { CheckIn, SlideActivitySummary, Student } from '../types';

export const SAMPLE_PROJECT_NAME = 'Renewable Energy Model';
export const SAMPLE_SLIDES_URL =
  'https://docs.google.com/presentation/d/1FairGradeRenewableSlidesDemo/edit';

const WIND_TURBINE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 420" width="640" height="420">
  <defs>
    <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#f1f5f9"/>
      <stop offset="100%" stop-color="#e2e8f0"/>
    </linearGradient>
    <linearGradient id="desk" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#d6b48c"/>
      <stop offset="100%" stop-color="#b89064"/>
    </linearGradient>
    <linearGradient id="cardboard" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#cfa26e"/>
      <stop offset="100%" stop-color="#a87948"/>
    </linearGradient>
    <linearGradient id="cardboardLight" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#e2bd91"/>
      <stop offset="100%" stop-color="#c4945e"/>
    </linearGradient>
  </defs>
  <rect width="640" height="300" fill="url(#wall)"/>
  <rect x="40" y="32" width="160" height="96" rx="6" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
  <text x="58" y="64" font-family="sans-serif" font-size="13" font-weight="700" fill="#334155">SCIENCE LAB B-12</text>
  <text x="58" y="86" font-family="sans-serif" font-size="11" fill="#64748b">Wind Power Prototype</text>
  <line x1="58" y1="100" x2="180" y2="100" stroke="#94a3b8" stroke-width="1.5" stroke-dasharray="4 3"/>
  <rect y="295" width="640" height="125" fill="url(#desk)"/>
  <line x1="0" y1="295" x2="640" y2="295" stroke="#9c7349" stroke-width="3"/>
  <ellipse cx="320" cy="348" rx="135" ry="18" fill="#7c5832" opacity="0.28"/>
  <polygon points="210,340 430,340 455,362 185,362" fill="url(#cardboard)" stroke="#8c5f32" stroke-width="2"/>
  <polygon points="185,362 455,362 455,372 185,372" fill="#9a6b3b" stroke="#7c5229" stroke-width="1.5"/>
  <rect x="242" y="344" width="156" height="14" rx="2" fill="#fef3c7" stroke="#d97706" stroke-width="1"/>
  <text x="320" y="354" text-anchor="middle" font-family="monospace" font-size="9" font-weight="700" fill="#78350f">NOAH - WIND TURBINE v2</text>
  <polygon points="296,342 308,148 332,148 344,342" fill="url(#cardboardLight)" stroke="#8c5f32" stroke-width="2"/>
  <line x1="312" y1="156" x2="303" y2="336" stroke="#b58450" stroke-width="1" stroke-dasharray="6 4"/>
  <line x1="328" y1="156" x2="337" y2="336" stroke="#b58450" stroke-width="1" stroke-dasharray="6 4"/>
  <rect x="284" y="128" width="76" height="32" rx="5" fill="url(#cardboard)" stroke="#7c5229" stroke-width="2"/>
  <rect x="332" y="135" width="18" height="18" rx="3" fill="#b45309" opacity="0.75"/>
  <path d="M350,145 Q388,165 375,270 Q370,320 400,340" fill="none" stroke="#dc2626" stroke-width="3"/>
  <path d="M350,149 Q378,175 366,275 Q362,320 390,342" fill="none" stroke="#1e293b" stroke-width="3"/>
  <rect x="385" y="328" width="38" height="14" rx="2" fill="#065f46" stroke="#064e3b" stroke-width="1.5"/>
  <circle cx="404" cy="326" r="5" fill="#22c55e"/>
  <circle cx="404" cy="326" r="9" fill="#4ade80" opacity="0.35"/>
  <g transform="translate(302,144)">
    <polygon points="-8,0 8,0 4,-115 -4,-115" fill="#ebd0ad" stroke="#8c5f32" stroke-width="2"/>
    <polygon points="0,-7 0,7 104,64 108,54" fill="#e2bd91" stroke="#8c5f32" stroke-width="2"/>
    <polygon points="0,-7 0,7 -104,64 -108,54" fill="#d9ad7c" stroke="#8c5f32" stroke-width="2"/>
    <circle cx="0" cy="0" r="14" fill="#a87948" stroke="#6b4420" stroke-width="2"/>
    <circle cx="0" cy="0" r="5" fill="#f8fafc"/>
  </g>
  <rect x="65" y="330" width="105" height="16" rx="2" fill="#fde047" stroke="#ca8a04" stroke-width="1.5" transform="rotate(-7 115 338)"/>
  <rect x="478" y="24" width="138" height="28" rx="14" fill="#0f172a" opacity="0.72"/>
  <text x="547" y="42" text-anchor="middle" font-family="sans-serif" font-size="11" font-weight="600" fill="#f8fafc">Physical Model Photo</text>
</svg>`;

export const WIND_TURBINE_MODEL_DATA_URL = `data:image/svg+xml;utf8,${encodeURIComponent(WIND_TURBINE_SVG)}`;

function hoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
}

export function createSampleStudents(): Student[] {
  return [
    {
      id: 'student-maya',
      name: 'Maya',
      role: 'Project Manager',
      avatarColor: 'bg-indigo-600',
      email: 'maya@school.edu',
    },
    {
      id: 'student-liam',
      name: 'Liam',
      role: 'Researcher',
      avatarColor: 'bg-emerald-600',
      email: 'liam@school.edu',
    },
    {
      id: 'student-chloe',
      name: 'Chloe',
      role: 'Slide Designer',
      avatarColor: 'bg-violet-600',
      email: 'chloe@school.edu',
    },
    {
      id: 'student-noah',
      name: 'Noah',
      role: 'Presenter',
      avatarColor: 'bg-amber-600',
      email: 'noah@school.edu',
    },
  ];
}

export function createSampleCheckIns(): CheckIn[] {
  return [
    {
      id: 'ci-1',
      studentId: 'student-maya',
      studentName: 'Maya',
      role: 'Project Manager',
      summary:
        'Set up the 5-day project timeline, broke down rubric deliverables by role, and shared milestone deadlines with the team.',
      proof: {
        link: 'https://docs.google.com/document/d/1RenewableEnergyTimeline/edit',
      },
      teamwork: {
        rating: 5,
        targetTeammate: 'Liam',
        feedback: 'Liam already started gathering solar conversion benchmarks on day one.',
      },
      timestamp: hoursAgo(96),
      authorEmail: 'maya@school.edu',
    },
    {
      id: 'ci-2',
      studentId: 'student-liam',
      studentName: 'Liam',
      role: 'Researcher',
      summary:
        'Compared monocrystalline (20–22%) vs. polycrystalline (15–17%) solar panel efficiency using NREL residential PV datasets and logged notes.',
      proof: {
        link: 'https://docs.google.com/document/d/1LiamSolarWindNotes/edit',
      },
      teamwork: {
        rating: 5,
        targetTeammate: 'Maya',
        feedback: 'Maya’s milestone checklist made it clear which numbers we needed first.',
      },
      timestamp: hoursAgo(92),
      authorEmail: 'liam@school.edu',
    },
    {
      id: 'ci-3',
      studentId: 'student-maya',
      studentName: 'Maya',
      role: 'Project Manager',
      summary:
        'Ran mid-week check-in, updated task status in our planning doc, and scheduled Thursday lunch rehearsal for the physical model demo.',
      proof: {
        link: 'https://docs.google.com/document/d/1RenewableEnergyTimeline/edit',
      },
      teamwork: {
        rating: 5,
        targetTeammate: 'Chloe',
        feedback: 'Chloe is super friendly and always keeps our group chat positive!',
      },
      timestamp: hoursAgo(48),
      authorEmail: 'maya@school.edu',
    },
    {
      id: 'ci-4',
      studentId: 'student-liam',
      studentName: 'Liam',
      role: 'Researcher',
      summary:
        'Calculated wind turbine Betz limit (59.3%) and three-blade tip speed ratio from IEA Wind reports; added citations for slides 4–6.',
      proof: {
        link: 'https://www.iea.org/energy-system/renewables/wind',
      },
      teamwork: {
        rating: 5,
        targetTeammate: 'Chloe',
        feedback: 'Chloe is awesome to work with and always volunteers to help out.',
      },
      timestamp: hoursAgo(44),
      authorEmail: 'liam@school.edu',
    },
    {
      id: 'ci-5',
      studentId: 'student-liam',
      studentName: 'Liam',
      role: 'Researcher',
      summary:
        'Cross-checked cost-per-kWh payback calculations (6.5 years for rooftop solar) and organized final bibliography links.',
      proof: {
        link: 'https://docs.google.com/document/d/1LiamSolarWindNotes/edit',
      },
      teamwork: {
        rating: 5,
        targetTeammate: 'Maya',
        feedback: 'Kept everyone coordinated ahead of the presentation deadline.',
      },
      timestamp: hoursAgo(24),
      authorEmail: 'liam@school.edu',
    },
    {
      id: 'ci-6',
      studentId: 'student-noah',
      studentName: 'Noah',
      role: 'Presenter',
      summary: 'Built cardboard wind turbine model.',
      proof: {
        imageUrl: WIND_TURBINE_MODEL_DATA_URL,
        imageName: 'cardboard-wind-turbine-model.svg',
        fileName: 'cardboard-wind-turbine-model.svg',
        fileMimeType: 'image/svg+xml',
      },
      proofAudit: {
        verified: true,
        confidence: 'High',
        auditNote:
          'Verified: Attached model image shows a physical 3-blade cardboard wind turbine prototype with wired LED test board, supporting Presenter demo work.',
        source: 'simulated',
      },
      teamwork: {
        rating: 5,
        targetTeammate: 'Liam',
        feedback: 'Liam’s blade angle research helped me angle the cardboard rotor blades properly.',
      },
      timestamp: hoursAgo(18),
      authorEmail: 'noah@school.edu',
    },
    {
      id: 'ci-7',
      studentId: 'student-maya',
      studentName: 'Maya',
      role: 'Project Manager',
      summary:
        'Reviewed final rubric checklist, confirmed Noah’s physical wind turbine model is ready for class demo, and locked speaking order.',
      proof: {
        link: 'https://docs.google.com/document/d/1RenewableEnergyTimeline/edit',
      },
      teamwork: {
        rating: 5,
        targetTeammate: 'Noah',
        feedback: 'Noah spent hours after school building and wiring the LED wind turbine prop.',
      },
      timestamp: hoursAgo(5),
      authorEmail: 'maya@school.edu',
    },
    {
      id: 'ci-8',
      studentId: 'student-chloe',
      studentName: 'Chloe',
      role: 'Slide Designer',
      summary: 'fixed fonts',
      proof: {},
      teamwork: {
        rating: 5,
        targetTeammate: 'Team Overall',
        feedback: 'Great group work everyone!',
      },
      timestamp: hoursAgo(0.75),
      authorEmail: 'chloe@school.edu',
    },
    {
      id: 'ci-9',
      studentId: 'student-chloe',
      studentName: 'Chloe',
      role: 'Slide Designer',
      summary: 'helped group',
      proof: {},
      teamwork: {
        rating: 5,
        targetTeammate: 'Maya',
        feedback: 'Maya is a super supportive project manager!',
      },
      timestamp: hoursAgo(0.35),
      authorEmail: 'chloe@school.edu',
    },
  ];
}

export function createSampleSlideActivity(students: Student[]): SlideActivitySummary {
  return buildSimulatedSlideActivity({
    url: SAMPLE_SLIDES_URL,
    students,
  });
}
