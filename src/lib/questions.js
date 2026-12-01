// Bilingual question bank for the offline interviewer.
// Placeholders: {name} {state} {district} {graduation} {optional} {hobby} {service} {work}
// Each question: { id, cat, en, hi, needs?: [fields], exam?: 'UPSC'|'BPSC' }

export const MEMBERS = [
  { id: 'chair', en: 'Chairperson', hi: 'अध्यक्ष', pitch: 0.9, rate: 0.92 },
  { id: 'm1', en: 'Member 1', hi: 'सदस्य 1', pitch: 1.05, rate: 0.98 },
  { id: 'm2', en: 'Member 2', hi: 'सदस्य 2', pitch: 0.95, rate: 1.0 },
  { id: 'm3', en: 'Member 3', hi: 'सदस्य 3', pitch: 1.15, rate: 0.96 },
  { id: 'm4', en: 'Member 4', hi: 'सदस्य 4', pitch: 1.0, rate: 0.94 },
];

// Which member usually takes which area (like a real board splitting the DAF)
export const MEMBER_AREAS = {
  chair: ['daf', 'service'],
  m1: ['state', 'bihar'],
  m2: ['education', 'optional', 'work'],
  m3: ['current', 'ir', 'economy'],
  m4: ['ethics', 'hobby', 'governance'],
};

export const OPENING = {
  en: 'Good morning {name}. Please be seated. Make yourself comfortable. To begin, tell us briefly about yourself.',
  hi: 'नमस्कार {name}। कृपया बैठिए, सहज हो जाइए। शुरुआत में, संक्षेप में अपने बारे में बताइए।',
};

export const CLOSING = {
  en: 'Thank you, {name}. Your interview is over. All the best.',
  hi: 'धन्यवाद {name}। आपका साक्षात्कार समाप्त हुआ। आपको शुभकामनाएँ।',
};

export const FOLLOW_UPS = [
  { en: 'Why do you say so? Can you justify that?', hi: 'आप ऐसा क्यों कहते हैं? इसे उचित ठहराइए।' },
  { en: 'Can you give us one concrete example?', hi: 'क्या आप एक ठोस उदाहरण दे सकते हैं?' },
  { en: 'What would be the counter-argument to what you just said?', hi: 'आपने जो कहा, उसके विरुद्ध क्या तर्क दिया जा सकता है?' },
  { en: 'If you were the District Magistrate, what would you do about it?', hi: 'यदि आप जिलाधिकारी होते, तो इस बारे में क्या करते?' },
  { en: 'Be brief — what is the single most important point here?', hi: 'संक्षेप में — इसमें सबसे महत्वपूर्ण बात क्या है?' },
  { en: 'Are you sure about that? Think again.', hi: 'क्या आप इस बारे में निश्चित हैं? एक बार फिर सोचिए।' },
];

export const QUESTIONS = [
  // ---- DAF / personal ----
  { id: 'daf1', cat: 'daf', needs: ['service'], en: 'Why do you want to join the {service}? Why not some other service?', hi: 'आप {service} में ही क्यों जाना चाहते हैं? किसी अन्य सेवा में क्यों नहीं?' },
  { id: 'daf2', cat: 'daf', en: 'What does your name mean? Is there any story behind it?', hi: 'आपके नाम का क्या अर्थ है? क्या इसके पीछे कोई कहानी है?' },
  { id: 'daf3', cat: 'daf', en: 'What are your three biggest strengths and one weakness you are working on?', hi: 'आपकी तीन सबसे बड़ी खूबियाँ क्या हैं, और एक कमज़ोरी जिस पर आप काम कर रहे हैं?' },
  { id: 'daf4', cat: 'daf', en: 'If you are not selected this time, what is your plan B?', hi: 'यदि इस बार आपका चयन नहीं होता, तो आपकी वैकल्पिक योजना क्या है?' },
  { id: 'daf5', cat: 'daf', en: 'Who has been the biggest influence on your life, and why?', hi: 'आपके जीवन पर सबसे अधिक प्रभाव किसका रहा है, और क्यों?' },
  { id: 'daf6', cat: 'daf', en: 'What has been the biggest failure in your life, and what did you learn from it?', hi: 'आपके जीवन की सबसे बड़ी असफलता क्या रही, और आपने उससे क्या सीखा?' },

  // ---- Service ----
  { id: 'srv1', cat: 'service', en: 'What, according to you, is the role of a civil servant in a democracy?', hi: 'आपके अनुसार लोकतंत्र में एक लोक सेवक की क्या भूमिका है?' },
  { id: 'srv2', cat: 'service', en: 'Civil servants are often accused of being status-quoist. Do you agree?', hi: 'लोक सेवकों पर अक्सर यथास्थितिवादी होने का आरोप लगता है। क्या आप सहमत हैं?' },
  { id: 'srv3', cat: 'service', en: 'What is the difference between neutrality and impartiality for a civil servant?', hi: 'एक लोक सेवक के लिए तटस्थता और निष्पक्षता में क्या अंतर है?' },
  { id: 'srv4', cat: 'service', en: 'Should there be lateral entry into the civil services? Give arguments on both sides.', hi: 'क्या सिविल सेवाओं में लेटरल एंट्री होनी चाहिए? दोनों पक्षों के तर्क दीजिए।' },

  // ---- Home state / district (generic) ----
  { id: 'st1', cat: 'state', needs: ['district'], en: 'You come from {district}. What is {district} famous for?', hi: 'आप {district} से आते हैं। {district} किस लिए प्रसिद्ध है?' },
  { id: 'st2', cat: 'state', needs: ['district'], en: 'If you were posted as the DM of {district}, what would be your first three priorities?', hi: 'यदि आपको {district} का जिलाधिकारी बनाया जाए, तो आपकी पहली तीन प्राथमिकताएँ क्या होंगी?' },
  { id: 'st3', cat: 'state', needs: ['state'], en: 'What are the major developmental challenges facing {state} today?', hi: '{state} के सामने आज प्रमुख विकासात्मक चुनौतियाँ क्या हैं?' },
  { id: 'st4', cat: 'state', needs: ['state'], en: 'Tell us about the art, culture or festivals unique to {state}.', hi: '{state} की विशिष्ट कला, संस्कृति या त्योहारों के बारे में बताइए।' },
  { id: 'st5', cat: 'state', needs: ['state'], en: 'Migration from many states is high. What is the situation in {state} and how can it be addressed?', hi: 'कई राज्यों से पलायन अधिक है। {state} में क्या स्थिति है और इसका समाधान कैसे हो सकता है?' },
  { id: 'st6', cat: 'state', needs: ['district'], en: 'Name one government scheme that has worked well in {district}, and one that has not. Why?', hi: '{district} में एक सरकारी योजना बताइए जो सफल रही और एक जो नहीं। क्यों?' },

  // ---- Bihar specific (BPSC & Bihar candidates) ----
  { id: 'bh1', cat: 'bihar', en: 'Bihar was once the seat of Magadh and Nalanda. Why did it lag behind in modern times?', hi: 'बिहार कभी मगध और नालंदा का केंद्र था। आधुनिक समय में यह पीछे क्यों रह गया?' },
  { id: 'bh2', cat: 'bihar', en: 'Floods in north Bihar recur every year. What long-term solutions would you suggest?', hi: 'उत्तर बिहार में हर वर्ष बाढ़ आती है। आप कौन से दीर्घकालिक समाधान सुझाएँगे?' },
  { id: 'bh3', cat: 'bihar', en: 'What has been the impact of prohibition in Bihar? Give a balanced view.', hi: 'बिहार में शराबबंदी का क्या प्रभाव रहा है? संतुलित दृष्टिकोण दीजिए।' },
  { id: 'bh4', cat: 'bihar', en: 'What is the Jeevika programme? How has it changed rural women\'s lives?', hi: 'जीविका कार्यक्रम क्या है? इसने ग्रामीण महिलाओं के जीवन को कैसे बदला है?' },
  { id: 'bh5', cat: 'bihar', en: 'Makhana and Madhubani painting have GI tags. How can Bihar leverage such products?', hi: 'मखाना और मधुबनी पेंटिंग को जीआई टैग मिला है। बिहार ऐसे उत्पादों का लाभ कैसे उठा सकता है?' },
  { id: 'bh6', cat: 'bihar', en: 'Why has industrialisation been slow in Bihar after bifurcation in 2000?', hi: 'वर्ष 2000 में विभाजन के बाद बिहार में औद्योगीकरण धीमा क्यों रहा?' },
  { id: 'bh7', cat: 'bihar', en: 'What is the significance of Chhath Puja in the social life of Bihar?', hi: 'बिहार के सामाजिक जीवन में छठ पूजा का क्या महत्व है?' },
  { id: 'bh8', cat: 'bihar', en: 'As a BDO in a Bihar block, how would you improve school attendance?', hi: 'बिहार के किसी प्रखंड में बीडीओ के रूप में आप विद्यालयों में उपस्थिति कैसे बढ़ाएँगे?' },

  // ---- Education ----
  { id: 'ed1', cat: 'education', needs: ['graduation'], en: 'You studied {graduation}. How will it help you as an administrator?', hi: 'आपने {graduation} की पढ़ाई की है। यह एक प्रशासक के रूप में आपकी कैसे मदद करेगी?' },
  { id: 'ed2', cat: 'education', needs: ['graduation'], en: 'Having studied {graduation}, why are you leaving that field for the civil services? Is it not a waste of resources?', hi: '{graduation} पढ़कर आप सिविल सेवा में क्यों आ रहे हैं? क्या यह संसाधनों की बर्बादी नहीं है?' },
  { id: 'ed3', cat: 'education', needs: ['graduation'], en: 'Tell us about one recent development in the field of {graduation}.', hi: '{graduation} के क्षेत्र में हाल के किसी एक विकास के बारे में बताइए।' },
  { id: 'ed4', cat: 'education', en: 'What are the main weaknesses of the Indian higher education system?', hi: 'भारतीय उच्च शिक्षा प्रणाली की मुख्य कमज़ोरियाँ क्या हैं?' },

  // ---- Optional ----
  { id: 'op1', cat: 'optional', needs: ['optional'], en: 'Why did you choose {optional} as your optional subject?', hi: 'आपने {optional} को वैकल्पिक विषय के रूप में क्यों चुना?' },
  { id: 'op2', cat: 'optional', needs: ['optional'], en: 'How is {optional} relevant to governance and public administration?', hi: '{optional} शासन और लोक प्रशासन के लिए कैसे प्रासंगिक है?' },
  { id: 'op3', cat: 'optional', needs: ['optional'], en: 'Name a thinker or concept from {optional} you disagree with, and why.', hi: '{optional} का कोई विचारक या अवधारणा बताइए जिससे आप असहमत हैं, और क्यों।' },

  // ---- Work experience ----
  { id: 'wk1', cat: 'work', needs: ['work'], en: 'You have worked as {work}. What did you learn there that is useful for administration?', hi: 'आपने {work} के रूप में काम किया है। वहाँ से आपने प्रशासन के लिए क्या सीखा?' },
  { id: 'wk2', cat: 'work', needs: ['work'], en: 'Why did you leave your job as {work}?', hi: 'आपने {work} की नौकरी क्यों छोड़ी?' },

  // ---- Hobbies ----
  { id: 'hb1', cat: 'hobby', needs: ['hobby'], en: 'You have mentioned {hobby} as a hobby. How long have you pursued it, and what have you gained from it?', hi: 'आपने {hobby} को अपना शौक बताया है। आप कब से इसे कर रहे हैं, और इससे आपको क्या मिला?' },
  { id: 'hb2', cat: 'hobby', needs: ['hobby'], en: 'Can {hobby} teach anything to an administrator?', hi: 'क्या {hobby} एक प्रशासक को कुछ सिखा सकता है?' },
  { id: 'hb3', cat: 'hobby', needs: ['hobby'], en: 'Tell us something about {hobby} that most people would not know.', hi: '{hobby} के बारे में कोई ऐसी बात बताइए जो ज़्यादातर लोग नहीं जानते।' },

  // ---- Ethics / situational ----
  { id: 'et1', cat: 'ethics', en: 'A local politician pressures you to transfer an honest officer. What will you do?', hi: 'एक स्थानीय नेता आप पर एक ईमानदार अधिकारी का तबादला करने का दबाव डालता है। आप क्या करेंगे?' },
  { id: 'et2', cat: 'ethics', en: 'Your close relative is found to be involved in a case you are handling. How will you proceed?', hi: 'जिस मामले को आप देख रहे हैं, उसमें आपका कोई निकट संबंधी शामिल पाया जाता है। आप कैसे आगे बढ़ेंगे?' },
  { id: 'et3', cat: 'ethics', en: 'During a flood, relief material is limited. How will you decide who gets it first?', hi: 'बाढ़ के दौरान राहत सामग्री सीमित है। आप कैसे तय करेंगे कि पहले किसे मिले?' },
  { id: 'et4', cat: 'ethics', en: 'Is it ever right for a civil servant to break a rule to help a poor person?', hi: 'क्या किसी गरीब व्यक्ति की मदद के लिए किसी लोक सेवक का नियम तोड़ना कभी उचित है?' },
  { id: 'et5', cat: 'ethics', en: 'A communal tension breaks out in your district at night. Walk us through your first two hours.', hi: 'रात में आपके जिले में सांप्रदायिक तनाव फैल जाता है। अपने पहले दो घंटों के कदम बताइए।' },
  { id: 'et6', cat: 'ethics', en: 'Your senior asks you to sign a file you believe is wrong. What will you do?', hi: 'आपके वरिष्ठ आपसे ऐसी फ़ाइल पर हस्ताक्षर करने को कहते हैं जिसे आप गलत मानते हैं। आप क्या करेंगे?' },

  // ---- Governance / polity ----
  { id: 'gv1', cat: 'governance', en: 'What is the importance of the 73rd Constitutional Amendment? Has it achieved its goals?', hi: '73वें संविधान संशोधन का क्या महत्व है? क्या इसने अपने लक्ष्य प्राप्त किए हैं?' },
  { id: 'gv2', cat: 'governance', en: 'How can technology reduce corruption in the delivery of welfare schemes?', hi: 'कल्याणकारी योजनाओं के वितरण में प्रौद्योगिकी भ्रष्टाचार को कैसे कम कर सकती है?' },
  { id: 'gv3', cat: 'governance', en: 'Should simultaneous elections be held in India? Give your view.', hi: 'क्या भारत में एक साथ चुनाव होने चाहिए? अपनी राय दीजिए।' },
  { id: 'gv4', cat: 'governance', en: 'What reforms would you suggest for the police in India?', hi: 'भारत में पुलिस के लिए आप कौन से सुधार सुझाएँगे?' },

  // ---- Current affairs / society ----
  { id: 'ca1', cat: 'current', en: 'What is one news item from this week that caught your attention, and why?', hi: 'इस सप्ताह की कौन सी खबर ने आपका ध्यान खींचा, और क्यों?' },
  { id: 'ca2', cat: 'current', en: 'How should India balance development with climate commitments?', hi: 'भारत को विकास और जलवायु प्रतिबद्धताओं के बीच संतुलन कैसे बनाना चाहिए?' },
  { id: 'ca3', cat: 'current', en: 'Artificial intelligence is changing jobs. What should the government do about it?', hi: 'कृत्रिम बुद्धिमत्ता नौकरियों को बदल रही है। सरकार को इस बारे में क्या करना चाहिए?' },
  { id: 'ca4', cat: 'current', en: 'What are the reasons behind the rising mental health concerns among youth?', hi: 'युवाओं में बढ़ती मानसिक स्वास्थ्य समस्याओं के क्या कारण हैं?' },
  { id: 'ca5', cat: 'current', en: 'Is social media strengthening or weakening Indian democracy?', hi: 'क्या सोशल मीडिया भारतीय लोकतंत्र को मज़बूत कर रहा है या कमज़ोर?' },

  // ---- International relations ----
  { id: 'ir1', cat: 'ir', en: 'How would you describe India\'s relations with its neighbours today?', hi: 'आज भारत के अपने पड़ोसियों के साथ संबंधों का आप कैसे वर्णन करेंगे?' },
  { id: 'ir2', cat: 'ir', en: 'Should India pursue strategic autonomy or align closely with one bloc?', hi: 'क्या भारत को रणनीतिक स्वायत्तता अपनानी चाहिए या किसी एक गुट के साथ निकटता?' },
  { id: 'ir3', cat: 'ir', en: 'What is the significance of the Indian diaspora for foreign policy?', hi: 'विदेश नीति के लिए भारतीय प्रवासी समुदाय का क्या महत्व है?' },

  // ---- Economy ----
  { id: 'ec1', cat: 'economy', en: 'Why is unemployment high despite good GDP growth?', hi: 'अच्छी जीडीपी वृद्धि के बावजूद बेरोज़गारी अधिक क्यों है?' },
  { id: 'ec2', cat: 'economy', en: 'Are freebies good economics or bad economics?', hi: 'मुफ़्त योजनाएँ (फ्रीबीज़) अच्छा अर्थशास्त्र हैं या बुरा?' },
  { id: 'ec3', cat: 'economy', en: 'How can farmers\' incomes be increased in a sustainable way?', hi: 'किसानों की आय को टिकाऊ तरीके से कैसे बढ़ाया जा सकता है?' },
];
