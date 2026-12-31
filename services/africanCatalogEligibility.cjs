'use strict';

// Synced from backend utils/osmPlaces.js at d2750db48ecdc10b0ccbbadb86137fd097c714c8.
// Classify the establishment's offerings, not the owner's origin, language or religion.
// One shared positive rule serves imports, live discovery and records previously imported.
const COUNTRY_SIGNALS = [
  // North (including the Sahrawi cultural area).
  'maroc|morocc|alg[eé]r|tunis|[eé]gypt|liby|sudan|soudan|sahraw|sahraou|sahara[ _-]+occidental|western[ _-]+sahara',
  // West.
  'b[eé]nin|burkin|cap[ _-]*vert|cap[ _-]*verd|cape[ _-]+verd|cabo[ _-]+verd|ivoir|c[oô]te[ _-]+d[’\x27 _-]*ivoire|gambie|gambia|ghan|guin[eé]|guinea|lib[eé]ri|mali(?:en(?:ne)?s?|ans?)?(?![\\p{L}])|mauritan|niger|nig[eé]ri|s[eé]n[eé]gal|sierra[ _-]+leon|togo|togolais',
  // Central.
  'angola|camerou|cameroon|centrafric|central[ _-]+afric|tchad|chad[ie]|chad|congo|gabon|[eé]quatoguine|s[aã]o[ _-]+tom|saotome',
  // East and the Indian Ocean.
  'burund|comor|djibout|[eé]rythr|eritre|[eé]thiop|kenya|madagas|malgach|malaw|mauritius|maurici|[iî]le[ _-]+maurice|mozambi|ougand|ugand|rwand|seychell|somal|sud[ _-]+soudan|south[ _-]+sudan|tanzan|zambi|zimbabw',
  // South.
  'botswan|eswatin|swazi|lesoth|namib|sud[ _-]+afric|south[ _-]+afric|afrique[ _-]+du[ _-]+sud',
];
const SPECIALTY_SIGNALS = [
  'africain|african|afrique|africa|afrika|afro(?![\\p{L}])|maghr[eé]b|kabyl|berb[eè]r|amazigh|swahili|capeton',
  'abidjan|dakar|kinshasa|brazzaville|douala|accra|lagos|addis[ _-]+abeba|antananarivo|casablanca|marrakech|tombouctou|bamako',
  'poulet[ _-]+dg|garba|placali|pondu|libok[eé]|chikwangue|ugali|nyama[ _-]+choma|braai|bunny[ _-]+chow|egusi|waakye|kelewele|ban[kq]u|tchep|yassa|maf[eé]|thi[eé]b|atti[eé]k[eé]|alloco|kedjenou|ndol[eé]|foufou|fufu|foutou|injera|suya|jollof|couscous|tajine|tagine|bissap|gnamakoudji|doro[ _-]+wat|shakshouka|shakshuka|bobotie|piri[ _-]+piri|harira|koshari',
];
const AFRICAN_RE = new RegExp(`(?<![\\p{L}\\p{N}])(?:${[...COUNTRY_SIGNALS, ...SPECIALTY_SIGNALS].join('|')})[\\p{L}]*(?![\\p{L}\\p{N}])`, 'iu');
// Prevent loose matches such as “Afrodite” or “Mali Pizza” from making a non-African offer eligible.
const NON_AFRICAN_CUISINE_RE = /(?<![\p{L}\p{N}])(?:japan|japon|thailand|thai|chinese|chinois|korean|vietnam|indian|indien|italian|italien|turkish|turque|greek|grecque|mexic|lebanes|libanais|caribbean|cara[iï]b|antill|sushi|ramen|pizza)[\p{L}]*(?![\p{L}\p{N}])/iu;
const hasAfricanSignal = (value) => AFRICAN_RE.test(String(value || ''));
// A generic/stale “pizza” tag should not override a clearly advertised African restaurant.
// A distinct foreign cuisine tag still excludes the listing, even if the name sounds African.
const AFRICAN_VENUE_RE = new RegExp(
  String.raw`(?<![\p{L}\p{N}])(?:restaurant|cuisine|sp[eé]cialit[eé]s)[ _-]+` + AFRICAN_RE.source,
  'iu'
);
const PIZZA_ONLY_RE = /^\s*pizza(?:_only)?\s*$/i;

const hasStaleCuisineLabel = (tags) => PIZZA_ONLY_RE.test(String(tags.cuisine || '')) &&
  AFRICAN_VENUE_RE.test(String(tags.name || ''));
const isAfricanPlace = (tags) => {
  const cuisine = String(tags.cuisine || '');
  if (hasStaleCuisineLabel(tags)) return true;
  if (NON_AFRICAN_CUISINE_RE.test(cuisine)) return false;
  if (NON_AFRICAN_CUISINE_RE.test(String(tags.name || '')) && !hasAfricanSignal(cuisine)) return false;
  return [tags.name, cuisine, tags.description, tags.products, tags.produce].some(hasAfricanSignal);
};

const isQuarantinedDirectoryPlace = (place) => String(place?.id ?? place?._id ?? '') === 'osm-curated-yamba-geneve';

module.exports = { isAfricanPlace, isQuarantinedDirectoryPlace };
