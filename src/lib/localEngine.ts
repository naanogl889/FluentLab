import {
  type EnglishAccent,
  type ListeningExercise,
  type RoleplayScenario,
  type SpeakingChallenge,
  type SpeechAnalysisReport,
  type UserState,
  type VocabItem,
} from '../types';
import { GRAMMAR_LESSONS, INITIAL_VOCAB } from '../data/learn';
import { LISTENING_EXERCISES } from '../data/listening';
import { SPEAKING_CHALLENGES } from '../data/speaking';

interface CorrectionRule {
  id: string;
  regex: RegExp;
  category:
    | 'Grammar Error'
    | 'Preposition'
    | 'Verb Tense'
    | 'Word Order'
    | 'Subject-Verb'
    | 'Spanish Interference'
    | 'Collocation'
    | 'Stylistic Upgrade';
  isMistake: boolean;
  replace: string | ((match: string, ...groups: string[]) => string);
  explanation: string;
  moreNatural: string;
  example: string;
  practice: {
    prompt: string;
    expected: string;
    hint: string;
  };
}

const CORRECTION_RULES: CorrectionRule[] = [
  // --- Spanish-to-English interference & false friends ---
  {
    id: 'sp-depend-of',
    regex: /\bdepend(s|ed|ing)?\s+of\b/i,
    category: 'Preposition',
    isMistake: true,
    replace: (_m, suf = '') => `depend${suf} on`,
    explanation: 'Spanish uses "depender de", but English always pairs "depend" with "on" (never "of").',
    moreNatural: 'It largely hinges on...',
    example: 'Whether we launch on time depends on final QA testing.',
    practice: {
      prompt: 'Fix the preposition: "It depends of the budget."',
      expected: 'depends on',
      hint: 'Change "of" to the preposition English uses with "depend".',
    },
  },
  {
    id: 'sp-married-with',
    regex: /\bmarried\s+with\b/i,
    category: 'Preposition',
    isMistake: true,
    replace: 'married to',
    explanation: 'From Spanish "casado con" — English uses "married to" for a spouse.',
    moreNatural: 'been married to ... for years',
    example: 'She has been married to an architect based in Bilbao.',
    practice: {
      prompt: 'Fix: "He is married with a doctor."',
      expected: 'married to',
      hint: 'Use "to" instead of "with".',
    },
  },
  {
    id: 'sp-explain-me',
    regex: /\bexplain(ed|s|ing)?\s+me\b/i,
    category: 'Preposition',
    isMistake: true,
    replace: (_m, suf = '') => `explain${suf} to me`,
    explanation: 'Unlike "explícame", "explain" cannot take an indirect object without "to".',
    moreNatural: 'walk me through...',
    example: 'Could you explain to me how the new pricing tier works?',
    practice: {
      prompt: 'Fix: "She explained me the contract."',
      expected: 'explained to me',
      hint: 'Insert "to" before "me".',
    },
  },
  {
    id: 'sp-tell-to',
    regex: /\btell\s+to\s+(me|him|her|us|them|you)\b/i,
    category: 'Preposition',
    isMistake: true,
    replace: (_m, p) => `tell ${p}`,
    explanation: 'No "to" is needed after "tell" — say "tell me", unlike Spanish "decir a mí".',
    moreNatural: 'let me know / fill me in',
    example: 'Tell me honestly what you thought of the proposal.',
    practice: {
      prompt: 'Fix: "He didn’t tell to me about the delay."',
      expected: 'tell me',
      hint: 'Drop "to" after "tell".',
    },
  },
  {
    id: 'sp-ask-to',
    regex: /\bask\s+to\s+(me|him|her|us|them|you|someone|people)\b/i,
    category: 'Preposition',
    isMistake: true,
    replace: (_m, p) => `ask ${p}`,
    explanation: '"Ask" takes the person directly without "to".',
    moreNatural: 'check with ...',
    example: 'I asked her whether the deadline could shift.',
    practice: {
      prompt: 'Fix: "Ask to the manager before booking."',
      expected: 'ask the manager',
      hint: 'Remove "to".',
    },
  },
  {
    id: 'sp-listen-music',
    regex: /\blisten\s+(music|podcasts|radio|the\s+news|him|her|me)\b/i,
    category: 'Preposition',
    isMistake: true,
    replace: (_m, obj) => `listen to ${obj}`,
    explanation: 'Spanish "escuchar música" has no preposition, but English requires "listen to".',
    moreNatural: 'put on some music / tune in to podcasts',
    example: 'I listen to British current-affairs podcasts on my commute.',
    practice: {
      prompt: 'Fix: "I love to listen podcasts."',
      expected: 'listen to podcasts',
      hint: 'Add "to" after "listen".',
    },
  },
  {
    id: 'sp-arrive-to',
    regex: /\barrive(d|s)?\s+to\b/i,
    category: 'Preposition',
    isMistake: true,
    replace: (_m, suf = '') => `arrive${suf} in/at`,
    explanation: 'Use "arrive in" for cities/countries and "arrive at" for buildings/events — never "arrive to".',
    moreNatural: 'get to / make it to',
    example: 'We arrived in London just before the keynote started.',
    practice: {
      prompt: 'Fix: "They arrived to Madrid late."',
      expected: 'arrived in',
      hint: 'Use "in" for cities and countries.',
    },
  },
  {
    id: 'sp-good-in',
    regex: /\bgood\s+in\s+(speaking|writing|english|maths|math|negotiating|managing|doing|cooking|presenting)\b/i,
    category: 'Preposition',
    isMistake: true,
    replace: (_m, noun) => `good at ${noun}`,
    explanation: 'From Spanish "bueno en" — English uses "good at" for skills and activities.',
    moreNatural: 'strong at / skilled in',
    example: 'She is remarkably good at defusing tense meetings.',
    practice: {
      prompt: 'Fix: "I am good in negotiating."',
      expected: 'good at',
      hint: 'Replace "in" with "at".',
    },
  },
  {
    id: 'sp-interested-on',
    regex: /\binterested\s+on\b/i,
    category: 'Preposition',
    isMistake: true,
    replace: 'interested in',
    explanation: 'English uses "interested in" (never "on").',
    moreNatural: 'keen on / drawn to',
    example: 'We are genuinely interested in expanding to northern Europe.',
    practice: {
      prompt: 'Fix: "Are you interested on joining?"',
      expected: 'interested in',
      hint: 'Use "in" after "interested".',
    },
  },
  {
    id: 'sp-dream-with',
    regex: /\bdream(ed|t|s|ing)?\s+with\b/i,
    category: 'Preposition',
    isMistake: true,
    replace: (_m, suf = '') => `dream${suf} of/about`,
    explanation: 'From Spanish "soñar con" — English says "dream of" (aspirations) or "dream about".',
    moreNatural: 'aspire to / picture myself',
    example: 'For years she dreamed of running her own studio.',
    practice: {
      prompt: 'Fix: "I always dreamed with living abroad."',
      expected: 'dreamed of',
      hint: 'Replace "with" with "of" or "about".',
    },
  },
  {
    id: 'sp-think-in',
    regex: /\bthink(ing|s)?\s+in\s+(changing|leaving|moving|buying|starting|going|doing|my)\b/i,
    category: 'Preposition',
    isMistake: true,
    replace: (_m, suf = '', obj) => `think${suf} about ${obj}`,
    explanation: 'From Spanish "pensar en" — use "think about" or "think of" instead of "think in".',
    moreNatural: 'consider / mull over',
    example: 'I have been thinking about switching to a hybrid schedule.',
    practice: {
      prompt: 'Fix: "I’m thinking in leaving my job."',
      expected: 'thinking about',
      hint: 'Use "about" (or "of") instead of "in".',
    },
  },
  {
    id: 'sp-consist-in',
    regex: /\bconsist(s|ed)?\s+in\b/i,
    category: 'Preposition',
    isMistake: true,
    replace: (_m, suf = '') => `consist${suf} of`,
    explanation: 'Say "consist of" for components (influenced by Spanish "consistir en").',
    moreNatural: 'be made up of / revolve around',
    example: 'The programme consists of five focused daily drills.',
    practice: {
      prompt: 'Fix: "The team consists in six engineers."',
      expected: 'consists of',
      hint: 'Use "of" with "consist".',
    },
  },
  {
    id: 'sp-discuss-about',
    regex: /\bdiscuss(ed|ing|es)?\s+about\b/i,
    category: 'Preposition',
    isMistake: true,
    replace: (_m, suf = '') => `discuss${suf}`,
    explanation: '"Discuss" is transitive — drop "about" (unlike "talk about").',
    moreNatural: 'unpack / weigh up',
    example: 'Let’s discuss the trade-offs before signing.',
    practice: {
      prompt: 'Fix: "We discussed about the budget."',
      expected: 'discussed the budget',
      hint: 'Remove "about".',
    },
  },
  {
    id: 'sp-assist-to',
    regex: /\bassist(ed|ing|s)?\s+to\s+(a|the|an|my|our)?\s*(meeting|class|conference|event|webinar|course|concert|party)\b/i,
    category: 'Spanish Interference',
    isMistake: true,
    replace: (_m, suf = '', art = '', ev) => `attend${suf} ${art ? art + ' ' : ''}${ev}`,
    explanation: 'False friend from "asistir a". In English, "assist" means "help"; use "attend" for events or meetings.',
    moreNatural: 'sit in on / show up to',
    example: 'Over forty clients attended the quarterly briefing.',
    practice: {
      prompt: 'Fix: "I will assist to the conference tomorrow."',
      expected: 'attend the conference',
      hint: 'Replace "assist to" with the verb for being present.',
    },
  },
  {
    id: 'sp-in-the-other-hand',
    regex: /\bin\s+the\s+other\s+hand\b/i,
    category: 'Spanish Interference',
    isMistake: true,
    replace: 'on the other hand',
    explanation: 'From Spanish "por otro lado" — English fixes this idiom as "on the other hand".',
    moreNatural: 'having said that / by the same token',
    example: 'Remote work cuts commuting; on the other hand, mentorship takes more effort.',
    practice: {
      prompt: 'Fix: "In the other hand, prices are rising."',
      expected: 'on the other hand',
      hint: 'Change "in" to "on".',
    },
  },
  {
    id: 'sp-in-my-opinion-think',
    regex: /\bin\s+my\s+opinion,?\s+i\s+think\b/i,
    category: 'Stylistic Upgrade',
    isMistake: false,
    replace: 'in my view',
    explanation: 'Grammatically understandable, though slightly redundant because both phrases express opinion.',
    moreNatural: 'I’d argue that / the way I see it',
    example: 'The way I see it, clarity beats complexity every time.',
    practice: {
      prompt: 'Tighten: "In my opinion, I think it’s risky."',
      expected: 'I think',
      hint: 'Keep just one opinion marker.',
    },
  },
  {
    id: 'sp-actually-false-friend',
    regex: /\bactually\s+(i\s+am|we\s+are|they\s+are|she\s+is|he\s+is|living|working|studying)\b/i,
    category: 'Spanish Interference',
    isMistake: true,
    replace: (_m, rest) => `currently ${rest}`,
    explanation: 'Spanish "actualmente" means "currently / at present". English "actually" means "in fact / really".',
    moreNatural: 'at the moment / right now',
    example: 'I am currently leading a small product team in Valencia.',
    practice: {
      prompt: 'Replace the false friend: "Actually I am working in Madrid."',
      expected: 'currently',
      hint: 'Use the adverb meaning "at present".',
    },
  },
  {
    id: 'sp-make-question',
    regex: /\b(make|made|making)\s+(a\s+)?question\b/i,
    category: 'Collocation',
    isMistake: true,
    replace: 'ask a question',
    explanation: 'From Spanish "hacer una pregunta" — English collocates "ask a question".',
    moreNatural: 'raise a quick point / check something',
    example: 'May I ask a quick question about that slide?',
    practice: {
      prompt: 'Fix: "Can I make a question?"',
      expected: 'ask a question',
      hint: 'Replace "make" with "ask".',
    },
  },
  {
    id: 'sp-do-mistake',
    regex: /\b(do|did|doing)\s+(a\s+|some\s+|many\s+)?mistake(s)?\b/i,
    category: 'Collocation',
    isMistake: true,
    replace: (_m, v, art = '', pl = '') => `${v === 'did' ? 'made' : v === 'doing' ? 'making' : 'make'} ${art}mistake${pl}`,
    explanation: 'English uses "make a mistake", never "do a mistake".',
    moreNatural: 'slip up / get something wrong',
    example: 'Everyone makes mistakes when improvising in a second language.',
    practice: {
      prompt: 'Fix: "I did a silly mistake."',
      expected: 'made a silly mistake',
      hint: 'Use "make/made" with "mistake".',
    },
  },
  {
    id: 'sp-make-party',
    regex: /\b(make|made|making)\s+(a\s+)?party\b/i,
    category: 'Collocation',
    isMistake: true,
    replace: 'throw a party / have a party',
    explanation: 'From "hacer una fiesta" — native speakers say "have" or "throw" a party.',
    moreNatural: 'host a get-together',
    example: 'They threw a farewell party on the rooftop.',
    practice: {
      prompt: 'Fix: "We made a party on Saturday."',
      expected: 'had a party',
      hint: 'Use "had" or "threw".',
    },
  },
  {
    id: 'sp-do-decision',
    regex: /\b(do|did|doing)\s+(a\s+|the\s+)?decision\b/i,
    category: 'Collocation',
    isMistake: true,
    replace: (_m, v, art = '') => `${v === 'did' ? 'made' : v === 'doing' ? 'making' : 'make'} ${art}decision`,
    explanation: 'In English, decisions are "made", not "done".',
    moreNatural: 'reach a decision / make a call',
    example: 'We need to make a tough decision before Friday.',
    practice: {
      prompt: 'Fix: "They did the right decision."',
      expected: 'made the right decision',
      hint: 'Use "make/made".',
    },
  },
  {
    id: 'sp-say-truth',
    regex: /\bsay(s|ing)?\s+the\s+truth\b|\bsaid\s+the\s+truth\b/i,
    category: 'Collocation',
    isMistake: true,
    replace: 'tell the truth',
    explanation: 'Fixed English collocation: "tell the truth" (not "say the truth" from "decir la verdad").',
    moreNatural: 'be upfront / to be completely honest',
    example: 'To tell the truth, I wasn’t convinced at first.',
    practice: {
      prompt: 'Fix: "She didn’t say the truth."',
      expected: 'tell the truth',
      hint: 'Use "tell" with "the truth".',
    },
  },
  {
    id: 'sp-make-homework',
    regex: /\b(make|made|making)\s+(my\s+|the\s+|some\s+)?homework\b/i,
    category: 'Collocation',
    isMistake: true,
    replace: 'do homework',
    explanation: 'English pairs "homework" (uncountable) with "do", not "make".',
    moreNatural: 'get through some study work',
    example: 'I did all my preparation work last night.',
    practice: {
      prompt: 'Fix: "I must make my homework."',
      expected: 'do my homework',
      hint: 'Use "do".',
    },
  },
  {
    id: 'sp-win-money',
    regex: /\b(win|won|winning)\s+(a\s+lot\s+of\s+|more\s+|good\s+|enough\s+)?money\b/i,
    category: 'Spanish Interference',
    isMistake: true,
    replace: 'earn money',
    explanation: 'From Spanish "ganar dinero" — "win" is for lotteries/games; use "earn" for salary/work.',
    moreNatural: 'make a decent living',
    example: 'Consultants can earn solid money once they build a reputation.',
    practice: {
      prompt: 'Fix: "He wins more money in that role."',
      expected: 'earns more money',
      hint: 'Use "earn" for income from work.',
    },
  },
  {
    id: 'sp-have-years',
    regex: /\b(have|has|had)\s+\d{1,2}\s+years(\s+old)?\b/i,
    category: 'Spanish Interference',
    isMistake: true,
    replace: (m) => {
      const age = m.match(/\d{1,2}/)?.[0] || '';
      return `am/is ${age} years old`;
    },
    explanation: 'Spanish uses "tener X años", whereas English expresses age with "be" ("I am 32").',
    moreNatural: 'in my early thirties / turned 32 last month',
    example: 'My brother is twenty-eight and lives in Seville.',
    practice: {
      prompt: 'Fix: "I have 29 years."',
      expected: 'am 29',
      hint: 'Use the verb "to be" for age.',
    },
  },
  {
    id: 'sp-strong-rain',
    regex: /\bstrong\s+rain\b/i,
    category: 'Collocation',
    isMistake: true,
    replace: 'heavy rain',
    explanation: 'In English, rain is "heavy" (not "strong" like "lluvia fuerte").',
    moreNatural: 'pouring rain / torrential rain',
    example: 'Heavy rain caused delays across the commuter line.',
    practice: {
      prompt: 'Fix: "There was strong rain yesterday."',
      expected: 'heavy rain',
      hint: 'Replace "strong" with the natural adjective for rain.',
    },
  },
  {
    id: 'sp-big-traffic',
    regex: /\b(big|strong)\s+traffic\b/i,
    category: 'Collocation',
    isMistake: true,
    replace: 'heavy traffic',
    explanation: 'English describes dense traffic as "heavy traffic".',
    moreNatural: 'gridlocked traffic / bumper-to-bumper',
    example: 'We hit heavy traffic leaving Barcelona at six.',
    practice: {
      prompt: 'Fix: "Sorry I’m late, big traffic."',
      expected: 'heavy traffic',
      hint: 'Traffic is "heavy", not "big".',
    },
  },
  {
    id: 'sp-pass-good-time',
    regex: /\b(pass|passed|passing)\s+a\s+good\s+time\b/i,
    category: 'Collocation',
    isMistake: true,
    replace: 'have a good time',
    explanation: 'From "pasarlo bien" — English says "have a good time" or "enjoy yourself".',
    moreNatural: 'have a blast / really enjoy it',
    example: 'We had a great time catching up in Dublin.',
    practice: {
      prompt: 'Fix: "I passed a really good time there."',
      expected: 'had a really good time',
      hint: 'Use "have/had".',
    },
  },
  {
    id: 'sp-for-to',
    regex: /\bfor\s+to\s+[a-z]{3,}\b/i,
    category: 'Spanish Interference',
    isMistake: true,
    replace: (m) => m.replace(/^for\s+/i, ''),
    explanation: 'From "para + infinitivo" — English expresses purpose with "to + verb" (never "for to").',
    moreNatural: 'in order to / so as to',
    example: 'I read every morning to sharpen my vocabulary.',
    practice: {
      prompt: 'Fix: "I went there for to talk to him."',
      expected: 'to talk',
      hint: 'Drop "for".',
    },
  },
  // --- Verb Tense & Grammar Errors ---
  {
    id: 'gr-since-duration',
    regex: /\bsince\s+(two|three|four|five|six|seven|eight|nine|ten|\d+)\s+(year|month|week|day|hour|minute)s?\b/i,
    category: 'Verb Tense',
    isMistake: true,
    replace: (m) => m.replace(/^since/i, 'for'),
    explanation: 'Use "for" + duration ("for three years") and "since" + starting point ("since 2023").',
    moreNatural: 'over the past three years',
    example: 'I have lived in Bilbao for three years.',
    practice: {
      prompt: 'Fix: "I’ve worked here since five years."',
      expected: 'for five years',
      hint: 'Use "for" before a duration.',
    },
  },
  {
    id: 'gr-am-living-since',
    regex: /\bi\s+am\s+(living|working|studying)\s+(.+?)\s+(since|for)\b/i,
    category: 'Verb Tense',
    isMistake: true,
    replace: (_m, verb, mid, prep) => `I have been ${verb} ${mid} ${prep}`,
    explanation: 'Actions starting in the past and continuing now require Present Perfect Continuous ("have been doing"), not Present Continuous.',
    moreNatural: 'I’ve been ... for a while now',
    example: 'I have been working in strategy since 2021.',
    practice: {
      prompt: 'Fix: "I am living here for two years."',
      expected: 'have been living',
      hint: 'Switch to present perfect continuous.',
    },
  },
  {
    id: 'gr-if-would-have',
    regex: /\bif\s+(i|you|we|they|he|she)\s+would\s+have\b/i,
    category: 'Verb Tense',
    isMistake: true,
    replace: (_m, subj) => `if ${subj} had`,
    explanation: 'Third conditionals use Past Perfect ("if I had known") in the if-clause, not "would have".',
    moreNatural: 'Had I known...',
    example: 'If I had known about the delay, I would have taken the train.',
    practice: {
      prompt: 'Fix: "If I would have seen it, I’d tell you."',
      expected: 'if I had seen',
      hint: 'Use "had" inside the if-clause.',
    },
  },
  {
    id: 'gr-uncountables',
    regex: /\b(informations|advices|equipments|researches|homeworks|furnitures)\b/i,
    category: 'Grammar Error',
    isMistake: true,
    replace: (m) => m.slice(0, -1),
    explanation: 'This noun is uncountable in English, so it does not take a plural "-s".',
    moreNatural: 'a piece of advice / key findings / useful data',
    example: 'She gave me genuinely practical advice before the pitch.',
    practice: {
      prompt: 'Fix: "Thank you for the great advices."',
      expected: 'advice',
      hint: 'Drop the plural "-s".',
    },
  },
  {
    id: 'gr-people-is',
    regex: /\bpeople\s+(is|was|has)\b/i,
    category: 'Subject-Verb',
    isMistake: true,
    replace: (_m, v) => `people ${v === 'is' ? 'are' : v === 'was' ? 'were' : 'have'}`,
    explanation: 'Spanish "la gente es" is singular, but English "people" is always plural ("people are").',
    moreNatural: 'folks tend to be / most people are',
    example: 'People are far more sceptical of headlines than they used to be.',
    practice: {
      prompt: 'Fix: "People is getting impatient."',
      expected: 'People are',
      hint: '"People" always takes a plural verb.',
    },
  },
  {
    id: 'gr-everyone-have',
    regex: /\b(everyone|everybody|someone|somebody|nobody|anyone)\s+(have|are|don't|do)\b/i,
    category: 'Subject-Verb',
    isMistake: true,
    replace: (_m, subj, v) => {
      const map: Record<string, string> = { have: 'has', are: 'is', "don't": "doesn't", do: 'does' };
      return `${subj} ${map[v.toLowerCase()] || v}`;
    },
    explanation: 'Indefinite pronouns like "everyone" or "someone" are grammatically singular in English.',
    moreNatural: 'Everyone has their own take...',
    example: 'Everyone has a slightly different view on hybrid work.',
    practice: {
      prompt: 'Fix: "Everyone have to attend."',
      expected: 'Everyone has',
      hint: 'Use the singular verb form.',
    },
  },
  {
    id: 'gr-he-dont',
    regex: /\b(he|she|it)\s+don['’]?t\b/i,
    category: 'Subject-Verb',
    isMistake: true,
    replace: (_m, s) => `${s} doesn't`,
    explanation: 'Third-person singular subjects ("he/she/it") take "doesn’t".',
    moreNatural: 'he/she simply doesn’t',
    example: 'She doesn’t agree with that timeline.',
    practice: {
      prompt: 'Fix: "He don’t care about the cost."',
      expected: "doesn't",
      hint: 'Use the 3rd-person singular negative auxiliary.',
    },
  },
  {
    id: 'gr-didnt-past',
    regex: /\bdidn['’]?t\s+(went|saw|had|made|knew|told|came|took|bought)\b/i,
    category: 'Verb Tense',
    isMistake: true,
    replace: (_m, v) => {
      const base: Record<string, string> = {
        went: 'go', saw: 'see', had: 'have', made: 'make', knew: 'know',
        told: 'tell', came: 'come', took: 'take', bought: 'buy',
      };
      return `didn't ${base[v.toLowerCase()] || v}`;
    },
    explanation: 'After "didn’t", always use the base infinitive form ("didn’t go", not "didn’t went").',
    moreNatural: 'never ended up going',
    example: 'We didn’t see the email until Monday morning.',
    practice: {
      prompt: 'Fix: "I didn’t went to the meeting."',
      expected: "didn't go",
      hint: 'Use the base verb after "didn’t".',
    },
  },
  {
    id: 'gr-must-to',
    regex: /\b(must|should|can|could|would|might)\s+to\s+[a-z]{2,}\b/i,
    category: 'Grammar Error',
    isMistake: true,
    replace: (m) => m.replace(/\s+to\s+/i, ' '),
    explanation: 'Modal verbs ("must", "should", "can", "might") are followed directly by the bare infinitive (no "to").',
    moreNatural: 'we ought to / we’d better',
    example: 'We should check the figures before presenting.',
    practice: {
      prompt: 'Fix: "We must to leave early."',
      expected: 'must leave',
      hint: 'Remove "to" after the modal verb.',
    },
  },
  {
    id: 'gr-more-better',
    regex: /\bmore\s+(better|worse|easier|faster|harder|bigger|cheaper)\b/i,
    category: 'Grammar Error',
    isMistake: true,
    replace: (_m, adj) => `much ${adj}`,
    explanation: 'Avoid double comparatives ("more better"). Use "much better" or "far better".',
    moreNatural: 'considerably better / noticeably easier',
    example: 'The revised slide deck is far better than the draft.',
    practice: {
      prompt: 'Fix: "This plan is more better."',
      expected: 'much better',
      hint: 'Replace "more" with "much" or "far".',
    },
  },
  {
    id: 'gr-enough-before-adj',
    regex: /\benough\s+(good|fast|big|strong|clear|long|easy|smart|important)\b/i,
    category: 'Word Order',
    isMistake: true,
    replace: (_m, adj) => `${adj} enough`,
    explanation: '"Enough" comes AFTER adjectives ("good enough"), not before them.',
    moreNatural: 'sufficiently clear / solid enough',
    example: 'The argument wasn’t convincing enough to sway the board.',
    practice: {
      prompt: 'Fix: "It isn’t enough good."',
      expected: 'good enough',
      hint: 'Place "enough" after the adjective.',
    },
  },
  {
    id: 'gr-indirect-question-order',
    regex: /\bdon['’]?t\s+know\s+(where|what|when|why|how)\s+(is|are|was|were)\s+(the|it|he|she|they|my|your)\b/i,
    category: 'Word Order',
    isMistake: true,
    replace: (_m, q, v, s) => `don't know ${q} ${s} ${v}`,
    explanation: 'Indirect questions keep normal statement word order ("where the office is"), not question inversion.',
    moreNatural: 'I’m not quite sure where ... is',
    example: 'I don’t know where the venue is located.',
    practice: {
      prompt: 'Fix: "I don’t know what is the problem."',
      expected: 'what the problem is',
      hint: 'Move the verb to the end.',
    },
  },
  {
    id: 'st-different-than-note',
    regex: /\bdifferent\s+than\b/i,
    category: 'Stylistic Upgrade',
    isMistake: false,
    replace: 'different from',
    explanation: 'Completely acceptable in American English! In formal British English, "different from" is slightly preferred.',
    moreNatural: 'distinct from / worlds apart from',
    example: 'European regulation is quite different from the US approach.',
    practice: {
      prompt: 'Try the British formal variant: "It’s different than ours."',
      expected: 'different from',
      hint: 'Swap "than" for "from".',
    },
  },
];

const OVERUSED_WORDS: Array<{ word: string; regex: RegExp; alternatives: string[] }> = [
  { word: 'very', regex: /\bvery\b/gi, alternatives: ['remarkably', 'genuinely', 'particularly', 'hugely'] },
  { word: 'good', regex: /\bgood\b/gi, alternatives: ['compelling', 'solid', 'effective', 'worthwhile'] },
  { word: 'bad', regex: /\bbad\b/gi, alternatives: ['flawed', 'counterproductive', 'damaging', 'disappointing'] },
  { word: 'big', regex: /\bbig\b/gi, alternatives: ['substantial', 'major', 'considerable', 'far-reaching'] },
  { word: 'important', regex: /\bimportant\b/gi, alternatives: ['crucial', 'decisive', 'pivotal', 'key'] },
  { word: 'thing', regex: /\bthing(s)?\b/gi, alternatives: ['factor', 'aspect', 'drawback', 'point'] },
  { word: 'really', regex: /\breally\b/gi, alternatives: ['deeply', 'genuinely', 'noticeably', 'decidedly'] },
];

const FILLER_REGEX = /\b(um|uh|er|erm|like|you know|basically|kind of|sort of|i mean)\b/gi;

const ADVANCED_MARKERS = [
  'having said that', 'mind you', 'to some extent', 'on balance', 'in hindsight',
  'with hindsight', 'fair enough', 'broadly speaking', 'nevertheless', 'whereas',
  'albeit', 'compelling', 'nuance', 'trade-off', 'double-edged', 'caveat',
  'ultimately', 'bear in mind', 'pinch of salt', 'grain of salt', 'gloss over',
  'push back', 'in the long run', 'bottom line', 'even though', 'despite',
  'although', 'however', 'moreover', 'on the other hand', 'as far as',
];

function clamp(n: number, min = 35, max = 96): number {
  return Math.max(min, Math.min(max, Math.round(n)));
}

function estimateCEFRFromScore(score: number): string {
  if (score >= 90) return 'C2';
  if (score >= 84) return 'C1+';
  if (score >= 76) return 'C1';
  if (score >= 68) return 'B2+';
  return 'B2';
}

export function analyzeSpeechLocally(payload: {
  transcript: string;
  prompt: string;
  mode: string;
  durationSeconds: number;
  hasLocalAudio?: boolean;
  level: string;
}): SpeechAnalysisReport {
  const text = payload.transcript.trim();
  const wordsArr = text.split(/\s+/).filter(Boolean);
  const wordCount = wordsArr.length;
  const wpm = payload.durationSeconds > 4 && wordCount > 0 ? Math.round((wordCount / payload.durationSeconds) * 60) : null;
  const lower = text.toLowerCase();

  // Detect real mistakes vs stylistic upgrades
  const mainMistakes: SpeechAnalysisReport['mainMistakes'] = [];
  let mistakeCount = 0;

  for (const rule of CORRECTION_RULES) {
    const match = text.match(rule.regex);
    if (match) {
      const matchedPhrase = match[0];
      const corrected =
        typeof rule.replace === 'function'
          ? matchedPhrase.replace(rule.regex, rule.replace as (...args: string[]) => string)
          : matchedPhrase.replace(rule.regex, rule.replace);

      if (rule.isMistake) mistakeCount += 1;
      mainMistakes.push({
        category: rule.category,
        isMistake: rule.isMistake,
        whatYouSaid: matchedPhrase,
        better: corrected,
        explanation: rule.explanation,
        moreNatural: rule.moreNatural,
        example: rule.example,
        practiceExercise: rule.practice,
      });
    }
    if (mainMistakes.length >= 6) break;
  }

  // Detect repeated simple words
  const repeatedWords: Array<{ word: string; count: number; alternatives: string[] }> = [];
  const soundMoreNatural: SpeechAnalysisReport['soundMoreNatural'] = [];
  for (const ow of OVERUSED_WORDS) {
    const hits = text.match(ow.regex);
    if (hits && hits.length >= 2) {
      repeatedWords.push({ word: ow.word, count: hits.length, alternatives: ow.alternatives });
      soundMoreNatural.push({
        insteadOf: `"${ow.word}" (${hits.length}x)`,
        tryThis: ow.alternatives.slice(0, 3).join(' / '),
        registerNote: 'Stylistic upgrade — your phrasing is fine, varying precision lifts you toward C1/C2.',
      });
    }
  }

  // Detect fillers
  const fillerHits = text.match(FILLER_REGEX) || [];
  const fillerWordsDetected = Array.from(new Set(fillerHits.map((f) => f.toLowerCase())));

  // Check advanced markers & lexical diversity
  const usedAdvanced = ADVANCED_MARKERS.filter((m) => lower.includes(m));
  const uniqueWords = new Set(wordsArr.map((w) => w.toLowerCase().replace(/[^a-z']/g, '')).filter((w) => w.length > 2));
  const lexicalRatio = wordCount > 0 ? uniqueWords.size / Math.max(1, wordCount) : 0.5;
  const sentences = text.split(/[.!?]+/).filter((s) => s.trim().length > 3);

  // Honest scoring without inflation
  const lengthBoost = wordCount >= 70 ? 10 : wordCount >= 35 ? 6 : wordCount >= 18 ? 2 : -10;
  const grammar = clamp(86 - mistakeCount * 8 + (usedAdvanced.length > 0 ? 4 : 0));
  const vocabulary = clamp(
    64 + Math.round(lexicalRatio * 20) + Math.min(12, usedAdvanced.length * 4) - repeatedWords.length * 3
  );
  const fluency = clamp(
    68 + lengthBoost - Math.min(14, fillerHits.length * 2) + (wpm && wpm >= 110 && wpm <= 165 ? 6 : 0)
  );
  const coherence = clamp(
    66 + Math.min(14, sentences.length * 3) + Math.min(12, usedAdvanced.length * 4) + (wordCount >= 30 ? 4 : -6)
  );
  const overallScore = Math.round((grammar + vocabulary + fluency + coherence) / 4);
  const estimatedLevel = estimateCEFRFromScore(overallScore);

  // Tailor natural upgrades if none triggered
  if (soundMoreNatural.length === 0) {
    soundMoreNatural.push(
      {
        insteadOf: 'Starting with "I think that..."',
        tryThis: 'I’d argue that… / The way I see it…',
        registerNote: 'C1 hedging sounds calmer and more persuasive in meetings and debates.',
      },
      {
        insteadOf: 'Saying "but" for every contrast',
        tryThis: 'Having said that,… / Mind you,…',
        registerNote: 'Varying discourse markers gives your speech natural rhythm.',
      }
    );
  }

  // Recommend 3 relevant expressions from INITIAL_VOCAB not already used
  const unusedVocab = INITIAL_VOCAB.filter((v) => !lower.includes(v.expression.toLowerCase().replace(/^to\s+/, '')));
  const newExpressions = unusedVocab.slice(0, 3).map((v) => ({
    expression: v.expression,
    meaningEs: v.meaningEs,
    example: v.example,
  }));

  const whatYouDidWell =
    usedAdvanced.length > 0
      ? `You naturally wove in advanced framing (${usedAdvanced.slice(0, 3).join(', ')}) and produced ${wordCount} words with clear intent.`
      : mistakeCount === 0 && wordCount >= 20
      ? `Clean, grammatically solid response (${wordCount} words) with zero flagged Spanish-transfer errors.`
      : `Good effort getting ${wordCount} words out spontaneously. Keep pushing toward longer linked clauses and richer hedging.`;

  const mainFocusForTomorrow =
    mistakeCount > 0
      ? `Fix "${mainMistakes[0].category}" slips like "${mainMistakes[0].whatYouSaid}" → "${mainMistakes[0].better}".`
      : repeatedWords.length > 0
      ? `Replace repeated words like "${repeatedWords[0].word}" with sharper C1 alternatives (${repeatedWords[0].alternatives.slice(0, 2).join(', ')}).`
      : `Weave in 2 hedging markers ("to some extent", "having said that") to sound even more effortless.`;

  return {
    mode: payload.mode,
    prompt: payload.prompt,
    overallScore,
    estimatedLevel,
    scores: {
      fluency,
      pronunciation: null, // Strictly honest: no paid acoustic scoring, no fake pronunciation number
      grammar,
      vocabulary,
      coherence,
    },
    pronunciationAvailable: false,
    pronunciationNotes: payload.hasLocalAudio
      ? 'Your audio recording is stored locally for self-review playback. Rule-based scoring only evaluates the transcript — listen back to check your stress, linking, and intonation.'
      : '',
    whatYouDidWell,
    mainMistakes,
    soundMoreNatural: soundMoreNatural.slice(0, 3),
    newExpressions,
    fillerWordsDetected,
    repeatedWords,
    evaluationSource: 'local-rules',
    limitationsNote:
      'Evaluated 100% locally on your device (€0, rule-based engine). Great for spotting recurring grammar, preposition, collocation, and Spanish-interference habits; it cannot hear accent or intonation, and subtle contextual nuance may need human review.',
    mainFocusForTomorrow,
    wordsPerMinute: wpm,
    wordCount,
    durationSeconds: payload.durationSeconds,
    transcript: text,
    analyzedAt: new Date().toISOString(),
  };
}

// =============================================================================
// ADAPTIVE MULTI-TURN CONVERSATION, ROLEPLAY & DEBATE ENGINE (LAYER 1)
// =============================================================================

function detectQuickRecast(userText: string): string | null {
  for (const rule of CORRECTION_RULES) {
    if (!rule.isMistake) continue;
    if (rule.regex.test(userText)) {
      const m = userText.match(rule.regex)?.[0] || '';
      const fix =
        typeof rule.replace === 'function'
          ? m.replace(rule.regex, rule.replace as (...args: string[]) => string)
          : m.replace(rule.regex, rule.replace);
      return fix;
    }
  }
  return null;
}

function extractKeyTopicWords(userText: string): string[] {
  const stop = new Set([
    'that', 'this', 'with', 'from', 'have', 'been', 'will', 'would', 'could', 'should',
    'about', 'there', 'their', 'they', 'them', 'what', 'when', 'where', 'which', 'while',
    'really', 'very', 'just', 'like', 'know', 'think', 'feel', 'make', 'more', 'some',
    'than', 'then', 'also', 'into', 'only', 'because', 'people', 'things', 'thing',
  ]);
  return userText
    .toLowerCase()
    .replace(/[^a-z\s-]/g, '')
    .split(/\s+/)
    .filter((w) => w.length >= 5 && !stop.has(w))
    .slice(0, 3);
}

function accentFlavor(accent: EnglishAccent): { agree: string; softPush: string; react: string } {
  if (accent === 'American English') {
    return { agree: 'That makes a lot of sense', softPush: 'Here’s the thing, though', react: 'I hear you on that' };
  }
  if (accent === 'Australian English') {
    return { agree: 'Fair enough, mate', softPush: 'Mind you, the tricky bit is', react: 'Yeah, totally get where you’re coming from' };
  }
  if (accent === 'Irish English') {
    return { agree: 'Fair play, that rings true', softPush: 'To be fair though', react: 'Ah, I see what you’re getting at' };
  }
  if (accent === 'Scottish English') {
    return { agree: 'That’s a sharp point', softPush: 'Aye, though I’d press you slightly on this', react: 'I appreciate the nuance there' };
  }
  return { agree: 'Fair point, actually', softPush: 'Having said that', react: 'I see where you’re coming from' };
}

export function generateLocalTutorReply(payload: {
  messages: Array<{ role: 'user' | 'assistant'; text: string }>;
  scenario: string;
  accent: EnglishAccent;
  mode: 'conversation' | 'debate' | 'roleplay';
  roleplayScenario?: RoleplayScenario | null;
  userWeaknesses?: string[];
}): string {
  const { messages, scenario, accent, mode, roleplayScenario, userWeaknesses = [] } = payload;
  const userTurns = messages.filter((m) => m.role === 'user');
  const turnCount = userTurns.length;
  const flavor = accentFlavor(accent);

  // First opening turn
  if (turnCount === 0) {
    if (mode === 'roleplay' && roleplayScenario) {
      return roleplayScenario.openingLine;
    }
    if (mode === 'debate') {
      return `Right, let’s dive straight into "${scenario}". I’ll play devil’s advocate for a moment: most people defend the popular side, yet there are serious practical costs we gloss over. Where do you genuinely stand, and what’s your strongest reason?`;
    }
    return `Great topic — "${scenario}". To get us rolling naturally, what’s your honest first take on this? Feel free to share a quick real-life example if one comes to mind.`;
  }

  const lastUser = userTurns[userTurns.length - 1].text.trim();
  const lower = lastUser.toLowerCase();
  const keywords = extractKeyTopicWords(lastUser);
  const anchor = keywords[0] ? `your point about ${keywords[0]}` : 'that angle';
  const recast = detectQuickRecast(lastUser);

  // Subtle conversational stance detection
  const agrees = /\b(agree|true|definitely|absolutely|yes|totally|good idea|support)\b/i.test(lower);
  const disagrees = /\b(disagree|no|never|against|wrong|unlikely|hard to|doubt|skeptical|sceptical)\b/i.test(lower);
  const hedged = /\b(depends|extent|however|although|mind you|having said that|balance|sometimes|maybe|both)\b/i.test(lower);
  const askedQuestion = lastUser.includes('?');
  const isShort = lastUser.split(/\s+/).length < 14;

  const subtleRecastPrefix = recast && turnCount % 2 === 0 ? `Right — so if we say "${recast}", ` : '';
  const weaknessNudge =
    userWeaknesses.length > 0 && turnCount === 3
      ? ` Try framing your next point with a nuance phrase like "to some extent" or "having said that".`
      : '';

  // Roleplay multi-turn progression referencing scenario objective & phrases
  if (mode === 'roleplay' && roleplayScenario) {
    const phraseHint = roleplayScenario.usefulPhrases[turnCount % roleplayScenario.usefulPhrases.length];
    if (turnCount === 1) {
      return `${subtleRecastPrefix}${flavor.react} regarding ${anchor}. Staying in character for a second — what would make this work smoothly from your side given "${roleplayScenario.objective.toLowerCase()}"?`;
    }
    if (turnCount === 2) {
      return `${flavor.softPush}, I still have a small reservation about the timing and practical side of ${anchor}. If we had to compromise halfway, what specifically would you propose?`;
    }
    if (turnCount === 3) {
      return `Alright, I’m almost sold — that’s a much more realistic angle. Before we wrap up, how would you sum up our next step concisely? (Tip: try weaving in "${phraseHint}".)`;
    }
    return `That sounds like a solid way forward — appreciate how calmly you handled that. Would you like to end here and check your coaching report, or push the negotiation one step further?`;
  }

  // Debate room adaptive rebuttal
  if (mode === 'debate') {
    if (isShort) {
      return `Interesting headline view, though I want to hear the reasoning underneath it. What concrete evidence or everyday example makes ${anchor} so convincing to you?`;
    }
    if (askedQuestion) {
      return `Good challenge back at me. Honestly, I’d weigh both short-term pressure and long-term habits before deciding — and that’s precisely why I’m sceptical of one-size-fits-all rules. How would you handle the exceptions?`;
    }
    if (hedged) {
      return `${flavor.agree} — that balanced framing is far more persuasive than a flat slogan. Push it one step further for me: if you had to make the call tomorrow without hedging, which risk feels more acceptable?`;
    }
    if (agrees) {
      return `${flavor.softPush}, playing devil’s advocate: critics looking at ${anchor} argue it creates unintended winners and losers almost immediately. How would you answer someone who genuinely loses out under that change?`;
    }
    if (disagrees) {
      return `Fair enough, you’re clearly not buying the hype around ${anchor}. Mind you, what would have to happen over the next five years for you to reconsider even slightly?`;
    }
    return `${subtleRecastPrefix}${flavor.react}. Still, if we zoom out ten years, what’s the strongest counterargument an honest opponent would raise against ${anchor}?${weaknessNudge}`;
  }

  // Free conversation depth progression
  if (askedQuestion) {
    return `To be honest, I’ve gone back and forth on that myself. On paper the simple answer looks neat, yet real life is rarely that tidy. What tipped the balance for you personally?`;
  }
  if (isShort) {
    return `Go on — tell me a bit more about that! What actually happened, or what first made you notice ${anchor}?`;
  }
  if (turnCount === 1) {
    return `${subtleRecastPrefix}${flavor.react} — especially ${anchor}. How differently do you think people in Spain view this compared to colleagues abroad?`;
  }
  if (turnCount === 2) {
    return `${flavor.agree}. Looking back a couple of years, has your own view shifted much, or did something specific confirm what you already suspected?`;
  }
  if (turnCount === 3) {
    return `${flavor.softPush}, suppose someone completely disagreed with you about ${anchor} over dinner tonight. How would you push back diplomatically without sounding defensive?${weaknessNudge}`;
  }
  if (turnCount === 4) {
    return `That’s a genuinely thoughtful take. If you had to boil the whole topic down to one practical takeaway in a single sentence, how would you phrase it?`;
  }
  return `Nicely put — this has been a sharp conversation. Whenever you’re ready, tap "Finish & get feedback" to review your vocabulary range, collocations, and any subtle slips to polish.`;
}

// =============================================================================
// LOCAL CONTEXTUAL DICTIONARY (ZERO-COST OFFLINE LEXICON)
// =============================================================================

interface DictionaryEntry {
  expression: string;
  ipa?: string;
  partOfSpeech?: string;
  meaningEs: string;
  explanationEn: string;
  register: string;
  level: string;
  example: string;
  collocations?: string[];
}

const CORE_LOCAL_LEXICON: Record<string, DictionaryEntry> = {
  caveat: {
    expression: 'caveat',
    ipa: '/ˈkæviæt/',
    partOfSpeech: 'noun',
    meaningEs: 'salvedad / advertencia / matiz',
    explanationEn: 'A warning, condition, or limitation you add so a claim is not taken as absolute.',
    register: 'formal / neutral',
    level: 'C1',
    example: 'I support the rollout, with one major caveat around staffing.',
    collocations: ['major caveat', 'important caveat', 'add a caveat'],
  },
  gloss: {
    expression: 'gloss over',
    ipa: '/ɡlɒs ˈəʊvə/',
    partOfSpeech: 'phrasal verb',
    meaningEs: 'pasar por alto / tratar por encima',
    explanationEn: 'To skip past or minimise an awkward detail or problem without addressing it properly.',
    register: 'neutral',
    level: 'C1',
    example: 'The presenter glossed over the dip in Q2 margins.',
    collocations: ['gloss over a flaw', 'gloss over the details'],
  },
  nuance: {
    expression: 'nuance',
    ipa: '/ˈnjuːɑːns/',
    partOfSpeech: 'noun',
    meaningEs: 'matiz / sutileza',
    explanationEn: 'A subtle difference in meaning, tone, opinion, or attitude.',
    register: 'neutral / academic',
    level: 'C1',
    example: 'Good diplomacy depends on reading the nuance behind polite phrasing.',
    collocations: ['subtle nuance', 'lose the nuance', 'rich in nuance'],
  },
  hedging: {
    expression: 'hedging',
    ipa: '/ˈhɛdʒɪŋ/',
    partOfSpeech: 'noun',
    meaningEs: 'matización / lenguaje cauto',
    explanationEn: 'Softening a statement with phrases like "to some extent" or "arguably" so you sound measured rather than dogmatic.',
    register: 'neutral / academic',
    level: 'C1',
    example: 'British speakers rely heavily on hedging when disagreeing politely.',
  },
  turnover: {
    expression: 'turnover',
    ipa: '/ˈtɜːnəʊvə/',
    partOfSpeech: 'noun',
    meaningEs: 'rotación de personal / facturación',
    explanationEn: 'In HR, the rate at which staff leave and are replaced; in UK business, total sales revenue.',
    register: 'business',
    level: 'C1',
    example: 'High staff turnover drains institutional knowledge fast.',
    collocations: ['staff turnover', 'annual turnover', 'reduce turnover'],
  },
  sceptical: {
    expression: 'sceptical (US: skeptical)',
    ipa: '/ˈskɛptɪkəl/',
    partOfSpeech: 'adjective',
    meaningEs: 'escéptico/a',
    explanationEn: 'Doubtful about a claim until solid evidence backs it up.',
    register: 'neutral',
    level: 'C1',
    example: 'Investors stayed sceptical until pilot retention numbers arrived.',
  },
  skeptical: {
    expression: 'skeptical (UK: sceptical)',
    ipa: '/ˈskɛptɪkəl/',
    partOfSpeech: 'adjective',
    meaningEs: 'escéptico/a',
    explanationEn: 'Doubtful about a claim until convincing evidence is presented.',
    register: 'neutral',
    level: 'C1',
    example: 'I remain skeptical about overnight productivity miracles.',
  },
  novelty: {
    expression: 'novelty',
    ipa: '/ˈnɒvəlti/',
    partOfSpeech: 'noun',
    meaningEs: 'novedad / efecto novedad',
    explanationEn: 'The quality of being new and exciting — often temporary ("once the novelty wears off").',
    register: 'neutral',
    level: 'C1',
    example: 'Once the novelty wore off, attendance reverted to normal.',
  },
  retention: {
    expression: 'retention',
    ipa: '/rɪˈtɛnʃən/',
    partOfSpeech: 'noun',
    meaningEs: 'retención / permanencia',
    explanationEn: 'Keeping employees, customers, or learned vocabulary over the long run.',
    register: 'business / academic',
    level: 'C1',
    example: 'Active recall drives far higher retention than passive rereading.',
  },
  haemorrhaging: {
    expression: 'haemorrhage (US: hemorrhage)',
    ipa: '/ˈhɛmərɪdʒ/',
    partOfSpeech: 'verb',
    meaningEs: 'perder a raudales / desangrarse',
    explanationEn: 'Figuratively, to lose money, talent, or customers rapidly and uncontrollably.',
    register: 'journalistic / emphatic',
    level: 'C2',
    example: 'The firm was haemorrhaging senior engineers before changing policy.',
  },
  tradeoff: {
    expression: 'trade-off',
    ipa: '/ˈtreɪdɒf/',
    partOfSpeech: 'noun',
    meaningEs: 'equilibrio / concesión mutua / sacrificio',
    explanationEn: 'A compromise where gaining one benefit means accepting a downside elsewhere.',
    register: 'neutral / business',
    level: 'C1',
    example: 'There is always a trade-off between speed and thoroughness.',
  },
  mind: {
    expression: 'mind you',
    ipa: '/ˈmaɪnd juː/',
    partOfSpeech: 'discourse marker',
    meaningEs: 'ahora bien / eso sí',
    explanationEn: 'Spoken British/Irish linker adding a contrasting nuance or caveat.',
    register: 'conversational',
    level: 'C1',
    example: 'It was pricey; mind you, the quality lasted ten years.',
  },
  actually: {
    expression: 'actually',
    ipa: '/ˈæktʃuəli/',
    partOfSpeech: 'adverb',
    meaningEs: 'en realidad / de hecho (NO "actualmente")',
    explanationEn: 'Classic Spanish false friend! Use "actually" to clarify truth or gently contradict — use "currently" for "at present".',
    register: 'neutral',
    level: 'B2',
    example: 'I thought it would be boring, but it was actually fascinating.',
  },
};

export function lookupWordLocally(
  rawWord: string,
  contextSentence: string,
  userVocab: VocabItem[] = []
): DictionaryEntry {
  const clean = rawWord.toLowerCase().replace(/^[^a-z'-]+|[^a-z'-]+$/g, '');

  // 1. Check exact / partial match in user vocab + INITIAL_VOCAB
  const vocabPool = [...userVocab, ...INITIAL_VOCAB];
  const matchedVocab = vocabPool.find((v) => {
    const expr = v.expression.toLowerCase();
    return expr === clean || expr.includes(clean) && clean.length >= 4;
  });
  if (matchedVocab) {
    return {
      expression: matchedVocab.expression,
      meaningEs: matchedVocab.meaningEs,
      explanationEn: matchedVocab.explanationEn,
      register: matchedVocab.register,
      level: matchedVocab.level,
      example: matchedVocab.example,
    };
  }

  // 2. Check listening exercises difficult expressions
  for (const ex of LISTENING_EXERCISES as ListeningExercise[]) {
    const hit = ex.difficultExpressions.find((d) => d.expression.toLowerCase().includes(clean) && clean.length >= 4);
    if (hit) {
      return {
        expression: hit.expression,
        meaningEs: hit.meaningEs,
        explanationEn: hit.note,
        register: ex.register,
        level: ex.level,
        example: contextSentence,
      };
    }
  }

  // 3. Check core offline C1/C2 lexicon
  const normalizedKey = clean.replace(/-/g, '');
  const coreHit = CORE_LOCAL_LEXICON[clean] || CORE_LOCAL_LEXICON[normalizedKey];
  if (coreHit) return coreHit;

  // 4. Check stem in core lexicon (e.g. "glossing" -> "gloss")
  for (const [k, entry] of Object.entries(CORE_LOCAL_LEXICON)) {
    if (clean.startsWith(k) && k.length >= 4) return entry;
  }

  // 5. Honest offline fallback (never fabricate fake meanings)
  const suffixHint = clean.endsWith('ly')
    ? 'Likely an adverb — check the verb or adjective it modifies in context.'
    : clean.endsWith('ing')
    ? 'Verb/gerund form — look for the action or noun role in the sentence.'
    : clean.endsWith('tion') || clean.endsWith('ment') || clean.endsWith('ness')
    ? 'Abstract noun — commonly used in C1 formal or analytical phrasing.'
    : 'Not yet in the offline mini-lexicon.';

  return {
    expression: rawWord,
    meaningEs: 'Añádela con tu nota (diccionario offline)',
    explanationEn: `${suffixHint} Context: "${contextSentence.slice(0, 120)}${contextSentence.length > 120 ? '…' : ''}"`,
    register: 'contextual',
    level: 'C1',
    example: contextSentence,
  };
}

// =============================================================================
// LOCAL SENTENCE EVALUATOR
// =============================================================================

export function evaluateSentenceLocally(payload: {
  target: string;
  userSentence: string;
  context?: string;
}): {
  isCorrect: boolean;
  score: number;
  feedback: string;
  naturalUpgrade: string;
  spanishNote?: string;
} {
  const { target, userSentence } = payload;
  const trimmed = userSentence.trim();
  const lower = trimmed.toLowerCase();
  const targetClean = target
    .toLowerCase()
    .replace(/^to\s+/, '')
    .replace(/\b(something|someone)\b/g, '')
    .trim();
  const targetWords = targetClean.split(/\s+/).filter((w) => w.length >= 3);
  const stemsMatched = targetWords.filter((w) => lower.includes(w.slice(0, Math.max(3, w.length - 2))));
  const usedTarget = targetWords.length === 0 || stemsMatched.length >= Math.max(1, Math.ceil(targetWords.length * 0.6));

  const analysis = analyzeSpeechLocally({
    transcript: trimmed,
    prompt: target,
    mode: 'sentence_production',
    durationSeconds: 0,
    level: 'C1',
  });

  const realMistakes = analysis.mainMistakes.filter((m) => m.isMistake !== false);
  const isCorrect = usedTarget && realMistakes.length === 0 && trimmed.split(/\s+/).length >= 5;
  const score = clamp(
    (usedTarget ? 68 : 35) +
      Math.min(20, trimmed.split(/\s+/).length * 2) -
      realMistakes.length * 14
  );

  let feedback = '';
  if (!usedTarget) {
    feedback = `Try weaving "${target}" (or its natural conjugated form) directly into your sentence.`;
  } else if (realMistakes.length > 0) {
    feedback = `Good use of "${target}", with one issue to fix: "${realMistakes[0].whatYouSaid}" → "${realMistakes[0].better}". ${realMistakes[0].explanation}`;
  } else if (trimmed.split(/\s+/).length < 6) {
    feedback = `Accurate, though quite short. Add a second clause showing contrast or consequence to make it sound truly C1.`;
  } else {
    feedback = `Clean, natural usage! No grammar or Spanish-transfer errors detected locally.`;
  }

  const vocabRef = INITIAL_VOCAB.find((v) => v.expression.toLowerCase().includes(targetClean));
  const grammarRef = GRAMMAR_LESSONS.find((g) => g.title.toLowerCase().includes(targetClean));

  return {
    isCorrect,
    score,
    feedback,
    naturalUpgrade:
      realMistakes[0]?.moreNatural ||
      vocabRef?.example ||
      grammarRef?.naturalExamples[0]?.sentence ||
      analysis.soundMoreNatural[0]?.tryThis ||
      trimmed,
    spanishNote: grammarRef?.spanishContrast || vocabRef?.meaningEs,
  };
}

// =============================================================================
// LOCAL EVIDENCE-BASED WEEKLY REPORT (ZERO INVENTED STATS)
// =============================================================================

export function generateLocalWeeklyReport(state: UserState): {
  headline: string;
  whatImproved: string;
  biggestWeaknesses: string;
  repeatingMistakes: string[];
  masteredExpressions: string[];
  fluencyVerdict: string;
  nextWeekFocus: string;
} {
  const skills = [
    { name: 'Speaking', val: state.skills.speaking },
    { name: 'Listening', val: state.skills.listening },
    { name: 'Vocabulary', val: state.skills.vocabulary },
    { name: 'Grammar', val: state.skills.grammar },
  ].sort((a, b) => b.val - a.val);

  const strongest = skills[0];
  const weakest = skills[skills.length - 1];
  const mastered = state.vocab.filter((v) => v.mastered).map((v) => v.expression);
  const snaps = state.weeklySnapshots;
  const speakingDelta = snaps.length >= 2 ? snaps[snaps.length - 1].speaking - snaps[snaps.length - 2].speaking : 0;
  const listeningDelta = snaps.length >= 2 ? snaps[snaps.length - 1].listening - snaps[snaps.length - 2].listening : 0;

  return {
    headline: `${state.weeklyMinutes} min logged · ${strongest.name} leads at ${strongest.val}/100`,
    whatImproved:
      speakingDelta > 0 || listeningDelta > 0
        ? `Week-over-week movement: Speaking ${speakingDelta >= 0 ? `+${speakingDelta}` : speakingDelta} pts, Listening ${listeningDelta >= 0 ? `+${listeningDelta}` : listeningDelta} pts. You have completed ${state.completedDays.length} daily plan mission${state.completedDays.length === 1 ? '' : 's'} so far.`
        : `Consistent baseline preserved across ${state.streakDays} active day${state.streakDays === 1 ? '' : 's'} (${state.history.length} saved activities). Complete another speaking or listening session to track upward momentum.`,
    biggestWeaknesses: `${weakest.name} is currently your lowest measured index (${weakest.val}/100), ${Math.abs(strongest.val - weakest.val)} pts behind ${strongest.name}.`,
    repeatingMistakes: state.recurringMistakes.slice(0, 3).map((m) => `${m.pattern}: "${m.exampleBad}" → "${m.exampleBetter}"`),
    masteredExpressions: mastered,
    fluencyVerdict: `Estimated ${state.currentLevel} (orientative local score, not certified). ${
      state.skills.pronunciation === null
        ? 'Pronunciation stays unmeasured until you review real audio recordings.'
        : `Recorded pronunciation index: ${state.skills.pronunciation}/100.`
    }`,
    nextWeekFocus: `Prioritise ${weakest.name} in ${state.dailyGoalMinutes}-minute daily missions${
      state.recurringMistakes[0] ? ` and actively drill "${state.recurringMistakes[0].pattern}".` : '.'
    }`,
  };
}

// =============================================================================
// LOCAL PERSONALIZED SPEAKING CHALLENGE GENERATOR
// =============================================================================

export function generateLocalChallenge(payload: {
  level: string;
  weaknesses: string[];
}): SpeakingChallenge {
  const bank: Array<Omit<SpeakingChallenge, 'id'>> = [
    {
      title: 'Is Hyper-Flexibility Making Work More Exhausting?',
      category: 'Workplace',
      level: 'C1',
      prompt: 'Argue whether always-on messaging and flexible hours give professionals real freedom or quietly erase boundaries.',
      prepSeconds: 45,
      speakSeconds: 90,
      targetExpressions: ['to some extent', 'a double-edged sword', 'having said that', 'draw the line'],
      guidingAngles: ['Autonomy vs. hidden pressure', 'Spanish work-culture contrast', 'Clear personal rule'],
    },
    {
      title: 'Should Big Cities Charge a Congestion Fee?',
      category: 'Urban Policy',
      level: 'C1',
      prompt: 'Make a balanced case for or against charging private cars to enter historic European city centres.',
      prepSeconds: 45,
      speakSeconds: 90,
      targetExpressions: ['on balance', 'in the long run', 'push back against', 'bear in mind'],
      guidingAngles: ['Fairness to commuters', 'Public transit readiness', 'One concrete compromise'],
    },
    {
      title: 'When Saying “No” Actually Earns Respect',
      category: 'Communication',
      level: 'C1',
      prompt: 'Describe a realistic workplace moment where declining a request diplomatically built more trust than saying yes.',
      prepSeconds: 30,
      speakSeconds: 90,
      targetExpressions: ['spread yourself thin', 'mind you', 'win someone over', 'boil down to'],
      guidingAngles: ['Hidden cost of overcommitting', 'Exact polite phrasing', 'Long-term outcome'],
    },
    {
      title: 'Is Consumer Convenience Worth the Social Cost?',
      category: 'Society',
      level: 'C1+',
      prompt: 'Discuss how same-day delivery and instant apps reshape patience, local shops, and invisible labour.',
      prepSeconds: 45,
      speakSeconds: 90,
      targetExpressions: ['at the expense of', 'creep up on us', 'gloss over', 'take a step back'],
      guidingAngles: ['Personal habit', 'Economic ripple effect', 'Balanced conclusion'],
    },
  ];

  const seed = Math.floor(Math.random() * bank.length);
  const chosen = bank[seed];
  const weaknessHint = payload.weaknesses[0] ? `Watch out for: ${payload.weaknesses[0]}.` : 'Aim for natural hedging phrases.';
  return {
    ...chosen,
    id: `sc-local-${Date.now()}`,
    guidingAngles: [...chosen.guidingAngles.slice(0, 2), weaknessHint],
  };
}

export function getLocalReferenceChallenges(): SpeakingChallenge[] {
  return SPEAKING_CHALLENGES;
}
