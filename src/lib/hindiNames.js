// Hindi (Devanagari) names for details candidates usually type in English, so Hindi questions read
// "बिहार के सामने…" rather than "Bihar के सामने…". Values that aren't recognised are left as typed;
// a candidate can also type their details in Hindi.

const PLACES = {
  // States and union territories
  'bihar': 'बिहार', 'uttar pradesh': 'उत्तर प्रदेश', 'up': 'उत्तर प्रदेश', 'jharkhand': 'झारखंड', 'madhya pradesh': 'मध्य प्रदेश',
  'rajasthan': 'राजस्थान', 'delhi': 'दिल्ली', 'new delhi': 'नई दिल्ली', 'maharashtra': 'महाराष्ट्र', 'west bengal': 'पश्चिम बंगाल',
  'odisha': 'ओडिशा', 'orissa': 'ओडिशा', 'haryana': 'हरियाणा', 'uttarakhand': 'उत्तराखंड', 'chhattisgarh': 'छत्तीसगढ़',
  'punjab': 'पंजाब', 'gujarat': 'गुजरात', 'karnataka': 'कर्नाटक', 'tamil nadu': 'तमिलनाडु', 'kerala': 'केरल',
  'andhra pradesh': 'आंध्र प्रदेश', 'telangana': 'तेलंगाना', 'assam': 'असम', 'himachal pradesh': 'हिमाचल प्रदेश',
  'jammu and kashmir': 'जम्मू और कश्मीर', 'goa': 'गोवा', 'sikkim': 'सिक्किम', 'manipur': 'मणिपुर', 'meghalaya': 'मेघालय',
  'mizoram': 'मिज़ोरम', 'nagaland': 'नागालैंड', 'tripura': 'त्रिपुरा', 'arunachal pradesh': 'अरुणाचल प्रदेश', 'ladakh': 'लद्दाख',
  // Bihar's districts, and the town names people often give instead
  'araria': 'अररिया', 'arwal': 'अरवल', 'aurangabad': 'औरंगाबाद', 'banka': 'बांका', 'begusarai': 'बेगूसराय',
  'bhagalpur': 'भागलपुर', 'bhojpur': 'भोजपुर', 'arrah': 'आरा', 'ara': 'आरा', 'buxar': 'बक्सर', 'darbhanga': 'दरभंगा',
  'east champaran': 'पूर्वी चंपारण', 'purba champaran': 'पूर्वी चंपारण', 'motihari': 'मोतिहारी', 'gaya': 'गया', 'gaya ji': 'गयाजी', 'gayaji': 'गयाजी',
  'gopalganj': 'गोपालगंज', 'jamui': 'जमुई', 'jehanabad': 'जहानाबाद', 'kaimur': 'कैमूर', 'bhabua': 'भभुआ', 'katihar': 'कटिहार',
  'khagaria': 'खगड़िया', 'kishanganj': 'किशनगंज', 'lakhisarai': 'लखीसराय', 'madhepura': 'मधेपुरा', 'madhubani': 'मधुबनी',
  'munger': 'मुंगेर', 'monghyr': 'मुंगेर', 'muzaffarpur': 'मुज़फ़्फ़रपुर', 'nalanda': 'नालंदा', 'bihar sharif': 'बिहारशरीफ़',
  'nawada': 'नवादा', 'patna': 'पटना', 'purnia': 'पूर्णिया', 'purnea': 'पूर्णिया', 'rohtas': 'रोहतास', 'sasaram': 'सासाराम',
  'saharsa': 'सहरसा', 'samastipur': 'समस्तीपुर', 'saran': 'सारण', 'chapra': 'छपरा', 'chhapra': 'छपरा', 'sheikhpura': 'शेखपुरा',
  'sheohar': 'शिवहर', 'sitamarhi': 'सीतामढ़ी', 'siwan': 'सीवान', 'supaul': 'सुपौल', 'vaishali': 'वैशाली', 'hajipur': 'हाजीपुर',
  'west champaran': 'पश्चिमी चंपारण', 'pashchim champaran': 'पश्चिमी चंपारण', 'bettiah': 'बेतिया',
  // Large cities nearby and elsewhere
  'lucknow': 'लखनऊ', 'varanasi': 'वाराणसी', 'prayagraj': 'प्रयागराज', 'allahabad': 'प्रयागराज', 'kanpur': 'कानपुर',
  'gorakhpur': 'गोरखपुर', 'ranchi': 'रांची', 'dhanbad': 'धनबाद', 'jamshedpur': 'जमशेदपुर', 'bokaro': 'बोकारो',
  'kolkata': 'कोलकाता', 'mumbai': 'मुंबई', 'jaipur': 'जयपुर', 'bhopal': 'भोपाल', 'indore': 'इंदौर', 'chennai': 'चेन्नई',
  'bengaluru': 'बेंगलुरु', 'bangalore': 'बेंगलुरु', 'hyderabad': 'हैदराबाद', 'pune': 'पुणे', 'ahmedabad': 'अहमदाबाद',
};

const SERVICES = {
  'indian administrative service': 'भारतीय प्रशासनिक सेवा', 'indian police service': 'भारतीय पुलिस सेवा',
  'indian foreign service': 'भारतीय विदेश सेवा', 'indian revenue service': 'भारतीय राजस्व सेवा',
  'bihar administrative service': 'बिहार प्रशासनिक सेवा', 'bihar police service': 'बिहार पुलिस सेवा',
};

const SUBJECTS = {
  'geography': 'भूगोल', 'history': 'इतिहास', 'public administration': 'लोक प्रशासन', 'sociology': 'समाजशास्त्र',
  'political science': 'राजनीति विज्ञान', 'political science and international relations': 'राजनीति विज्ञान और अंतरराष्ट्रीय संबंध',
  'psir': 'राजनीति विज्ञान और अंतरराष्ट्रीय संबंध', 'anthropology': 'मानवशास्त्र', 'philosophy': 'दर्शनशास्त्र',
  'hindi': 'हिंदी', 'hindi literature': 'हिंदी साहित्य', 'english': 'अंग्रेज़ी', 'english literature': 'अंग्रेज़ी साहित्य',
  'economics': 'अर्थशास्त्र', 'psychology': 'मनोविज्ञान', 'law': 'विधि', 'mathematics': 'गणित', 'maths': 'गणित',
  'physics': 'भौतिकी', 'chemistry': 'रसायन विज्ञान', 'botany': 'वनस्पति विज्ञान', 'zoology': 'प्राणी विज्ञान',
  'agriculture': 'कृषि', 'commerce': 'वाणिज्य', 'commerce and accountancy': 'वाणिज्य और लेखाशास्त्र', 'management': 'प्रबंधन',
  'medical science': 'चिकित्सा विज्ञान', 'geology': 'भूविज्ञान', 'science': 'विज्ञान', 'arts': 'कला',
  'civil engineering': 'सिविल इंजीनियरिंग', 'mechanical engineering': 'मैकेनिकल इंजीनियरिंग',
  'electrical engineering': 'इलेक्ट्रिकल इंजीनियरिंग', 'electronics engineering': 'इलेक्ट्रॉनिक्स इंजीनियरिंग',
  'electronics and communication engineering': 'इलेक्ट्रॉनिक्स और संचार इंजीनियरिंग',
  'computer science': 'कंप्यूटर साइंस', 'computer science engineering': 'कंप्यूटर साइंस इंजीनियरिंग',
  'computer science and engineering': 'कंप्यूटर साइंस इंजीनियरिंग', 'information technology': 'सूचना प्रौद्योगिकी',
  'engineering': 'इंजीनियरिंग', 'statistics': 'सांख्यिकी', 'biotechnology': 'जैव प्रौद्योगिकी', 'pharmacy': 'फ़ार्मेसी',
};

const DEGREES = {
  'b.a.': 'बी.ए.', 'ba': 'बी.ए.', 'b.sc.': 'बी.एससी.', 'bsc': 'बी.एससी.', 'b.tech': 'बी.टेक', 'btech': 'बी.टेक',
  'b.e.': 'बी.ई.', 'be': 'बी.ई.', 'b.com': 'बी.कॉम', 'bcom': 'बी.कॉम', 'm.a.': 'एम.ए.', 'ma': 'एम.ए.',
  'm.sc.': 'एम.एससी.', 'msc': 'एम.एससी.', 'm.tech': 'एम.टेक', 'mtech': 'एम.टेक', 'mba': 'एमबीए', 'mbbs': 'एमबीबीएस',
  'llb': 'एलएलबी', 'll.b.': 'एलएलबी', 'bca': 'बीसीए', 'mca': 'एमसीए', 'bba': 'बीबीए', 'phd': 'पीएचडी', 'ph.d.': 'पीएचडी',
};

const HOBBIES = {
  'chess': 'शतरंज', 'cricket': 'क्रिकेट', 'football': 'फ़ुटबॉल', 'badminton': 'बैडमिंटन', 'kabaddi': 'कबड्डी',
  'volleyball': 'वॉलीबॉल', 'table tennis': 'टेबल टेनिस', 'reading': 'पढ़ना', 'reading books': 'पुस्तकें पढ़ना',
  'book reading': 'पुस्तकें पढ़ना', 'music': 'संगीत', 'singing': 'गायन', 'dancing': 'नृत्य', 'dance': 'नृत्य',
  'painting': 'चित्रकारी', 'drawing': 'चित्रकारी', 'sketching': 'रेखाचित्र बनाना', 'cooking': 'खाना बनाना',
  'travelling': 'यात्रा करना', 'traveling': 'यात्रा करना', 'travel': 'यात्रा करना', 'yoga': 'योग', 'meditation': 'ध्यान',
  'gardening': 'बागवानी', 'photography': 'फ़ोटोग्राफ़ी', 'writing': 'लेखन', 'poetry': 'कविता', 'hindi poetry': 'हिंदी कविता',
  'poetry writing': 'कविता लेखन', 'blogging': 'ब्लॉग लेखन', 'running': 'दौड़ना', 'cycling': 'साइकिल चलाना',
  'swimming': 'तैराकी', 'teaching': 'पढ़ाना', 'volunteering': 'स्वयंसेवा', 'social work': 'समाज सेवा',
  'watching movies': 'फ़िल्में देखना', 'movies': 'फ़िल्में देखना', 'calisthenics': 'कैलिस्थेनिक्स', 'gym': 'व्यायाम',
};

const key = (s) => s.trim().toLowerCase().replace(/\s+/g, ' ');
const look = (dict, s) => dict[key(s)] || dict[key(s).replace(/^the /, '')];

// "B.Tech Civil Engineering", "BA (History)", "Civil Engineering" → Hindi; anything partly unknown stays as typed.
function subjectToHindi(s) {
  const whole = look(SUBJECTS, s) || look(DEGREES, s);
  if (whole) return whole;
  const m = s.trim().match(/^([A-Za-z.]+)\s*(?:in\s+|\(|-|,)?\s*([^)]*)\)?$/i);
  if (!m) return null;
  const deg = look(DEGREES, m[1]);
  const subj = m[2] ? look(SUBJECTS, m[2]) : '';
  return deg && subj !== undefined && subj !== null ? `${deg}${subj ? ' ' + subj : ''}`.trim() : null;
}

const FIELDS = {
  state: (s) => look(PLACES, s),
  district: (s) => look(PLACES, s),
  service: (s) => look(SERVICES, s),
  optional: (s) => look(SUBJECTS, s),
  graduation: subjectToHindi,
  hobby: (s) => look(HOBBIES, s),
};

// The profile with recognised values in Hindi, for filling Hindi question templates.
export function hindiProfile(p) {
  const out = { ...p };
  for (const [field, conv] of Object.entries(FIELDS)) {
    const v = (p[field] || '').toString();
    if (!v.trim() || /[ऀ-ॿ]/.test(v)) continue; // empty, or already in Hindi
    const hi = conv(v);
    if (hi) out[field] = hi;
  }
  return out;
}
