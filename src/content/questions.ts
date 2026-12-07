import type { ComprehensionQuestion } from "@/lib/schemas/passage";

/**
 * One comprehension question per curated passage (Phase 6), answerable from
 * the passage alone. Kept apart from library.ts, which mirrors the legacy data;
 * content/index.ts joins them. Correct answers are spread across positions.
 */
export const questions: Record<string, ComprehensionQuestion> = {
  "a-day-longer-than-a-year": {
    question: "Why is a day on Venus longer than its year?",
    options: [
      "It travels around the Sun faster than it spins once",
      "It is the planet closest to the Sun",
      "Its thick clouds hide the Sun for months",
      "It spins in the same direction as Earth",
    ],
    answerIndex: 0,
    explanation: "Venus takes about 243 Earth days to spin once, but only 225 days to travel around the Sun.",
  },
  "the-planet-that-could-float": {
    question: "Why could Saturn float in a giant bathtub, in theory?",
    options: [
      "Its rings hold it up like a raft",
      "Its average density is lower than water",
      "It is the smallest planet in the solar system",
      "It is made mostly of chunks of ice",
    ],
    answerIndex: 1,
    explanation: "The passage says Saturn's average density is lower than water, so in theory it would float.",
  },
  "looking-into-the-past": {
    question: "Why do we always see the Sun as it was eight minutes ago?",
    options: [
      "Our eyes need eight minutes to adjust to bright light",
      "The Sun only shines every eight minutes",
      "Sunlight takes about eight minutes to reach us",
      "Earth's atmosphere slows the light down to a stop",
    ],
    answerIndex: 2,
    explanation: "Light needs time to cross space: sunlight takes about eight minutes to arrive.",
  },
  "a-teaspoon-that-weighs-a-mountain": {
    question: "What would a teaspoon of neutron star material weigh on Earth?",
    options: ["About twenty kilograms", "As much as a city", "About one tonne", "Around a billion tonnes"],
    answerIndex: 3,
    explanation: "The material is so dense that a single teaspoon would weigh around a billion tonnes on Earth.",
  },
  "the-hungriest-organ": {
    question: "What do brain scans show about the idea that we use only ten percent of our brains?",
    options: [
      "It is a myth: almost every part is active during a day",
      "It is true while we are sitting still",
      "It is true only while we sleep",
      "It is true for most adults but not for children",
    ],
    answerIndex: 0,
    explanation: "The passage calls it a myth: scans show almost every part of the brain is active over a day.",
  },
  "why-sleep-makes-you-smarter": {
    question: "According to the passage, why can studying all night before an exam work badly?",
    options: [
      "Exams are always easier in the afternoon",
      "Sleep is when the brain stores memories and cleans itself",
      "The brain cannot read in artificial light",
      "Studying less always gives better marks",
    ],
    answerIndex: 1,
    explanation: "While you sleep, the brain moves memories into long-term storage and flushes out waste.",
  },
  "a-body-that-rebuilds-itself": {
    question: "What protects the stomach from its own strong acid?",
    options: [
      "The bones around it",
      "Water that we drink with food",
      "A thick layer of mucus and a lining that renews itself",
      "A layer of metal that the acid cannot dissolve",
    ],
    answerIndex: 2,
    explanation: "The secret is a thick layer of mucus, along with a lining that constantly renews itself.",
  },
  "goosebumps-are-a-leftover": {
    question: "How were goosebumps useful for our hairy ancestors?",
    options: [
      "They helped them hear music more clearly",
      "They made their skin harder to cut",
      "They helped them sweat when it was hot",
      "Raised fur kept warm air in and made them look bigger",
    ],
    answerIndex: 3,
    explanation: "Raised fur trapped warm air and made an animal look bigger to a threat.",
  },
  "cleopatra-and-the-moon-landing": {
    question: "Which event was Cleopatra closer to in time?",
    options: [
      "The Moon landing",
      "The building of the Great Pyramid of Giza",
      "The first writing in Mesopotamia",
      "She was exactly in the middle of the two",
    ],
    answerIndex: 0,
    explanation: "She lived closer in time to the Moon landing than to the building of the Great Pyramid.",
  },
  "writing-began-with-accounting": {
    question: "What was cuneiform first invented for?",
    options: [
      "Writing poems and stories",
      "Keeping records of things like grain and sheep",
      "Sending letters to other kingdoms",
      "Teaching children to read",
    ],
    answerIndex: 1,
    explanation: "It was invented to keep records: how much grain was stored and how many sheep someone owned.",
  },
  "the-melted-chocolate-bar": {
    question: "What made Percy Spencer notice the effect of the microwaves?",
    options: [
      "His popcorn burned in a pan",
      "His radar stopped working",
      "A chocolate bar in his pocket melted",
      "His kitchen counter became hot",
    ],
    answerIndex: 2,
    explanation: "While working with radar equipment, he noticed that a chocolate bar in his pocket had melted.",
  },
  "a-glue-that-failed": {
    question: "What problem did the weak glue finally solve?",
    options: [
      "Paper that tore too easily",
      "Glue that dried too slowly",
      "Song books that were too heavy",
      "Bookmarks falling out of a song book",
    ],
    answerIndex: 3,
    explanation: "A colleague used it to make bookmarks that stayed in his church song book.",
  },
  "how-long-a-habit-really-takes": {
    question: "What did the study find about missing a single day?",
    options: [
      "It did not seriously damage forming the habit",
      "It meant starting again from day one",
      "It doubled the time the habit took",
      "It stopped the habit from ever becoming automatic",
    ],
    answerIndex: 0,
    explanation: "The passage says missing a single day did not seriously damage the process.",
  },
  "why-unfinished-tasks-bother-you": {
    question: "When did the waiters forget the orders?",
    options: [
      "As soon as they wrote them down",
      "Soon after the bill was paid",
      "At the end of every week",
      "Before the food reached the table",
    ],
    answerIndex: 1,
    explanation: "They remembered orders perfectly until the bill was paid, then forgot them almost immediately.",
  },
  "nobody-is-watching-as-much-as-you-think": {
    question: "In the experiment, how many people really noticed the embarrassing T-shirt?",
    options: ["Almost everyone", "About half", "Around a quarter", "Nobody at all"],
    answerIndex: 2,
    explanation: "Students guessed about half would notice it, but in reality only around a quarter did.",
  },
  "the-limit-of-friendship": {
    question: "According to Dunbar, why is there a limit to our relationships?",
    options: [
      "Most people only remember a hundred and fifty names",
      "Parties are too small for more people",
      "People move house too often",
      "Real relationships need time and mental energy",
    ],
    answerIndex: 3,
    explanation: "The limit seems to come from how much time and mental energy real relationships require.",
  },
  "three-hearts-and-blue-blood": {
    question: "Why is an octopus's blood blue?",
    options: [
      "It uses copper, not iron, to carry oxygen",
      "It lives in cold, deep water",
      "It has three hearts instead of one",
      "Its neurons are in its arms",
    ],
    answerIndex: 0,
    explanation: "It uses a copper-based molecule to carry oxygen instead of iron, which makes our blood red.",
  },
  "the-ocean-we-barely-know": {
    question: "What do phytoplankton produce?",
    options: [
      "Most of the salt in the sea",
      "Roughly half of the oxygen in the air",
      "Maps of the sea floor",
      "The colour of the ocean",
    ],
    answerIndex: 1,
    explanation: "Tiny drifting plants called phytoplankton produce roughly half of the oxygen in the air.",
  },
  "crows-never-forget-a-face": {
    question: "What suggests that crows taught each other about the dangerous person?",
    options: [
      "They followed the researchers home",
      "They stopped visiting the campus",
      "Crows that were never caught also scolded the mask",
      "They learned to remove the tags",
    ],
    answerIndex: 2,
    explanation: "Crows that had never been caught joined in, suggesting the birds had taught each other.",
  },
  "the-toughest-animal-alive": {
    question: "What do tardigrades do when their environment dries out?",
    options: [
      "They swim to the deep sea",
      "They grow a hard shell",
      "They lay eggs and die",
      "They curl up, lose almost all their water and go dormant",
    ],
    answerIndex: 3,
    explanation: "They curl up, lose almost all their water and enter a dormant state.",
  },
  "nintendo-started-with-cards": {
    question: "What did Nintendo make when it was founded in 1889?",
    options: ["Hand-made playing cards", "Electronic toys", "Instant rice", "Taxi services"],
    answerIndex: 0,
    explanation: "Nintendo was founded in Kyoto in 1889 to make hand-made playing cards.",
  },
  "what-ikea-really-means": {
    question: "Where did the flat-pack idea come from?",
    options: [
      "Ingvar Kamprad's farm in Sweden",
      "An employee who took the legs off a table to fit it in a car",
      "A competitor who sold cheaper furniture",
      "A rule about shipping boxes",
    ],
    answerIndex: 1,
    explanation: "An employee took the legs off a table so it would fit into a car.",
  },
  "china-invented-paper-money": {
    question: "Why did Tang dynasty merchants use 'flying money'?",
    options: [
      "Coins were not allowed in markets",
      "It was easier to hide from thieves",
      "So they did not have to carry heavy coins far",
      "Marco Polo asked them to use it",
    ],
    answerIndex: 2,
    explanation: "Merchants used paper certificates so they did not have to carry heavy coins over long distances.",
  },
  "the-decoy-that-sells": {
    question: "What was the print-only option really for?",
    options: [
      "Selling more printed magazines",
      "Giving students a cheaper choice",
      "Testing which students read online",
      "Making the combined offer look like a bargain",
    ],
    answerIndex: 3,
    explanation: "It was a decoy: nobody wanted it, but it made the expensive deal look like a bargain.",
  },
  "english-speaks-arabic": {
    question: "Which English word comes from the name of the scholar al-Khwarizmi?",
    options: ["Algorithm", "Algebra", "Sugar", "Zero"],
    answerIndex: 0,
    explanation: "Algebra comes from al-jabr, a book title, while algorithm comes from al-Khwarizmi's name.",
  },
  "when-nice-meant-foolish": {
    question: "What did the word silly mean in Old English?",
    options: ["Foolish", "Happy or blessed", "Precise", "Ignorant"],
    answerIndex: 1,
    explanation: "In Old English silly meant happy or blessed, and only much later came to mean foolish.",
  },
  "coffees-yemeni-roots": {
    question: "Where does the earliest reliable evidence of coffee drinking come from?",
    options: ["Ethiopia", "Istanbul", "Yemen", "Europe"],
    answerIndex: 2,
    explanation: "The goat herder is a legend; the earliest reliable evidence comes from Yemen in the fifteenth century.",
  },
  "italy-without-tomatoes": {
    question: "Why did many Europeans first grow tomatoes only as decorative plants?",
    options: [
      "Tomatoes did not grow well in Italy",
      "Tomatoes were too expensive to eat",
      "The Church did not allow people to eat them",
      "They belong to a plant family with poisonous species",
    ],
    answerIndex: 3,
    explanation: "Tomatoes belong to the same family as some poisonous species, so many Europeans were suspicious.",
  },
  "the-internet-lives-under-the-sea": {
    question: "How does almost all data travel between continents?",
    options: [
      "Through cables on the ocean floor",
      "Through satellites in space",
      "Through radio towers on islands",
      "Through cables carried by ships",
    ],
    answerIndex: 0,
    explanation: "Almost all data between continents moves through cables lying on the ocean floor.",
  },
  "the-first-computer-bug": {
    question: "What did the engineers find inside the Harvard Mark II?",
    options: ["A broken glass fibre", "A real moth", "A note from Grace Hopper", "A mistake in the code"],
    answerIndex: 1,
    explanation: "They discovered a real moth trapped in one of its parts and taped it into their logbook.",
  },
  "more-power-than-apollo": {
    question: "What lesson does the passage draw from the Apollo computer?",
    options: [
      "Old computers were faster than people think",
      "Phones should not be used for space travel",
      "Clever thinking can matter more than raw power",
      "More memory always means better results",
    ],
    answerIndex: 2,
    explanation: "It calls the tiny computer a reminder that clever thinking can matter more than raw power.",
  },
  "the-imitation-game": {
    question: "When does a machine pass Turing's imitation game?",
    options: [
      "When it can solve a hard maths problem",
      "When it can see the judge",
      "When it writes faster than a person",
      "When the judge cannot reliably tell it from the person",
    ],
    answerIndex: 3,
    explanation: "If the judge cannot reliably tell which one is the machine, the machine passes.",
  },
};
