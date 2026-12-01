// Interview rooms. BPSC boards are named after Bihar's rivers (Ganga, Son, Bagmati, Mahananda) and
// sit a Chairman + 3 members; the UPSC board sits a Chairperson + 4 members.
// Question style per BPSC board comes from the 70th BPSC transcripts (see lib/bpsc70.js).
import { BPSC_BOARDS } from '../lib/bpsc70.js';

// Figure specs. Stylised, not likenesses of any real person.
const PEOPLE = {
  chairM: { label: { en: 'Chairman', hi: 'अध्यक्ष' }, sex: 'm', age: 'senior', skin: '#a8754f', hair: 'grey', glasses: true, mustache: true, outfit: 'bandhgala', color: '#2b2f3a', accent: '#c9a45c' },
  chairF: { label: { en: 'Chairperson', hi: 'अध्यक्षा' }, sex: 'f', age: 'senior', skin: '#b98262', hair: 'greybun', glasses: true, outfit: 'saree', color: '#7a2e3a', accent: '#e0b354', bindi: true },
  m1: { label: { en: 'Member 1', hi: 'सदस्य 1' }, sex: 'm', age: 'mid', skin: '#8d5a3b', hair: 'short', outfit: 'jacket', color: '#3d4a2f', accent: '#efe6d2', mustache: true },
  m2: { label: { en: 'Member 2', hi: 'सदस्य 2' }, sex: 'm', age: 'mid', skin: '#c28b63', hair: 'side', glasses: true, outfit: 'suit', color: '#1f2b45', accent: '#9a3b3b' },
  m3f: { label: { en: 'Member 3', hi: 'सदस्य 3' }, sex: 'f', age: 'mid', skin: '#9c6644', hair: 'bun', outfit: 'saree', color: '#1d6b6b', accent: '#e8c46a', bindi: true },
  m4: { label: { en: 'Member 4', hi: 'सदस्य 4' }, sex: 'm', age: 'senior', skin: '#7a4b31', hair: 'bald', outfit: 'kurta', color: '#e9e2d0', accent: '#6b4a2b', glasses: true },
  m4f: { label: { en: 'Member 4', hi: 'सदस्य 4' }, sex: 'f', age: 'mid', skin: '#b07a55', hair: 'long', outfit: 'blazer', color: '#4a2d5c', accent: '#f0d9c0' },
};

const seatLabel = (id, sex) => (id === 'chair' ? (sex === 'f' ? { en: 'Chairperson', hi: 'अध्यक्षा' } : { en: 'Chairman', hi: 'अध्यक्ष' }) : { en: `Member ${id.slice(1)}`, hi: `सदस्य ${id.slice(1)}` });
const pick = (k, id) => ({ ...PEOPLE[k], id, label: seatLabel(id, PEOPLE[k].sex) });

export const ROOMS = {
  upsc: {
    id: 'upsc', exam: 'UPSC', name: { en: 'UPSC Board Room', hi: 'यूपीएससी बोर्ड कक्ष' },
    blurb: 'Five-member Personality Test board. Calm, probing, DAF-driven.',
    wall: '#e7dcc6', panel: '#6e4a2e', carpet: '#7c2f2f', accent: '#b88a3b', light: '#ffe2b8',
    painting: 'hills',
    members: [pick('m2', 'm1'), pick('m1', 'm2'), pick('chairM', 'chair'), pick('m3f', 'm3'), pick('m4f', 'm4')],
  },
  ganga: {
    id: 'ganga', exam: 'BPSC', board: 'Ganga', name: { en: 'Ganga Board', hi: 'गंगा बोर्ड' },
    wall: '#e6e0cf', panel: '#5b4030', carpet: '#24456b', accent: '#c7a55a', light: '#fff0d6', painting: 'river',
    members: [pick('m1', 'm1'), pick('chairM', 'chair'), pick('m3f', 'm3'), pick('m2', 'm2')],
  },
  son: {
    id: 'son', exam: 'BPSC', board: 'Son', name: { en: 'Son Board', hi: 'सोन बोर्ड' },
    wall: '#ece2cc', panel: '#6a3f26', carpet: '#6b3a1f', accent: '#d39b4a', light: '#ffe6bf', painting: 'sand',
    members: [pick('m2', 'm1'), pick('chairM', 'chair'), pick('m1', 'm2'), pick('m3f', 'm3')],
  },
  bagmati: {
    id: 'bagmati', exam: 'BPSC', board: 'Bagmati', name: { en: 'Bagmati Board', hi: 'बागमती बोर्ड' },
    wall: '#dfe5dc', panel: '#4c3a2c', carpet: '#2f5a43', accent: '#b9a46a', light: '#fff4dc', painting: 'fields',
    members: [pick('m4', 'm1'), pick('chairF', 'chair'), pick('m2', 'm2'), pick('m1', 'm3')],
  },
  mahananda: {
    id: 'mahananda', exam: 'BPSC', board: 'Mahananda', name: { en: 'Mahananda Board', hi: 'महानंदा बोर्ड' },
    wall: '#e9e1d4', panel: '#553627', carpet: '#5a2a4a', accent: '#cfa25c', light: '#ffe9cc', painting: 'tea',
    members: [pick('m1', 'm1'), pick('chairM', 'chair'), pick('m3f', 'm2'), pick('m2', 'm3')],
  },
};

for (const r of Object.values(ROOMS)) {
  if (r.board) {
    const p = BPSC_BOARDS[r.board];
    r.stats = p;
    const top = Object.entries(p.topics).filter(([k]) => k !== 'general').slice(0, 3).map(([k]) => k);
    r.blurb = `Chairman + 3 members. From ${p.interviews} recorded 70th-BPSC interviews: ~${Math.round(p.avgQuestions)} questions each, ${Math.round(p.hindiShare * 100)}% asked in Hindi/Hinglish; leans to ${top.join(', ')}.`;
  }
}

export const roomsForExam = (exam) => Object.values(ROOMS).filter((r) => r.exam === exam);
export const memberOf = (room, id) => room.members.find((m) => m.id === id) || room.members.find((m) => m.id === 'chair');
