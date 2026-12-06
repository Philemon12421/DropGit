// Countries used by the Top-50 leaderboards. `terms` are the location strings we search for on
// GitHub profiles (country name first, then well-known cities / aliases people actually type).
// Dependency-free so both the browser and the API server can import it.

export interface Country {
  code: string; // ISO-3166 alpha-2
  name: string;
  terms: string[];
}

/** Country-code top-level domain used to recognise local websites and e-mail addresses (e.g. "gh"). */
export function tldFor(code: string): string {
  const c = code.toLowerCase();
  return c === 'gb' ? 'uk' : c;
}

export const COUNTRIES: Country[] = [
  // Featured first
  {
    code: 'GH',
    name: 'Ghana',
    terms: [
      'Ghana', 'Accra', 'Kumasi', 'Tema', 'Takoradi', 'Tamale', 'Cape Coast', 'Sunyani', 'Koforidua', 'Ho, Volta',
      'Kasoa', 'Madina', 'Legon', 'Osu', 'Spintex', 'East Legon', 'Adenta', 'Teshie', 'Winneba', 'Obuasi', 'Bolgatanga',
      'Wa, Upper West', 'Greater Accra', 'Ashanti', 'Volta Region', 'Bono Region', 'Upper East', 'Upper West', 'GH',
    ],
  },
  {
    code: 'NG',
    name: 'Nigeria',
    terms: [
      'Nigeria', 'Lagos', 'Abuja', 'Ibadan', 'Port Harcourt', 'Kano', 'Kaduna', 'Enugu', 'Benin City', 'Owerri',
      'Abeokuta', 'Ogun', 'Oyo State', 'Ilorin', 'Jos, Plateau', 'Warri', 'Uyo', 'Akure', 'Lekki', 'Ikeja', 'Yaba', 'Surulere',
      'Anambra', 'Delta State', 'Rivers State', 'Imo State', 'Osun', 'Ondo', 'Edo State', 'Plateau State', 'NG',
    ],
  },

  // Africa
  { code: 'KE', name: 'Kenya', terms: ['Kenya', 'Nairobi'] },
  { code: 'ZA', name: 'South Africa', terms: ['South Africa', 'Johannesburg', 'Cape Town'] },
  { code: 'EG', name: 'Egypt', terms: ['Egypt', 'Cairo'] },
  { code: 'ET', name: 'Ethiopia', terms: ['Ethiopia', 'Addis Ababa'] },
  { code: 'TZ', name: 'Tanzania', terms: ['Tanzania', 'Dar es Salaam'] },
  { code: 'UG', name: 'Uganda', terms: ['Uganda', 'Kampala'] },
  { code: 'RW', name: 'Rwanda', terms: ['Rwanda', 'Kigali'] },
  { code: 'SN', name: 'Senegal', terms: ['Senegal', 'Dakar'] },
  { code: 'CM', name: 'Cameroon', terms: ['Cameroon', 'Douala', 'Yaounde'] },
  { code: 'CI', name: "Côte d'Ivoire", terms: ["Côte d'Ivoire", 'Ivory Coast', 'Abidjan'] },
  { code: 'MA', name: 'Morocco', terms: ['Morocco', 'Casablanca', 'Rabat'] },
  { code: 'TN', name: 'Tunisia', terms: ['Tunisia', 'Tunis'] },
  { code: 'DZ', name: 'Algeria', terms: ['Algeria', 'Algiers'] },
  { code: 'ZW', name: 'Zimbabwe', terms: ['Zimbabwe', 'Harare'] },
  { code: 'ZM', name: 'Zambia', terms: ['Zambia', 'Lusaka'] },

  // Asia
  { code: 'IN', name: 'India', terms: ['India', 'Bangalore', 'Bengaluru', 'Hyderabad', 'Mumbai', 'Delhi'] },
  { code: 'PK', name: 'Pakistan', terms: ['Pakistan', 'Karachi', 'Lahore', 'Islamabad'] },
  { code: 'BD', name: 'Bangladesh', terms: ['Bangladesh', 'Dhaka'] },
  { code: 'LK', name: 'Sri Lanka', terms: ['Sri Lanka', 'Colombo'] },
  { code: 'NP', name: 'Nepal', terms: ['Nepal', 'Kathmandu'] },
  { code: 'CN', name: 'China', terms: ['China', 'Beijing', 'Shanghai', 'Shenzhen', 'Hangzhou'] },
  { code: 'JP', name: 'Japan', terms: ['Japan', 'Tokyo', 'Osaka'] },
  { code: 'KR', name: 'South Korea', terms: ['South Korea', 'Korea', 'Seoul'] },
  { code: 'VN', name: 'Vietnam', terms: ['Vietnam', 'Hanoi', 'Ho Chi Minh'] },
  { code: 'ID', name: 'Indonesia', terms: ['Indonesia', 'Jakarta'] },
  { code: 'PH', name: 'Philippines', terms: ['Philippines', 'Manila'] },
  { code: 'TH', name: 'Thailand', terms: ['Thailand', 'Bangkok'] },
  { code: 'MY', name: 'Malaysia', terms: ['Malaysia', 'Kuala Lumpur'] },
  { code: 'SG', name: 'Singapore', terms: ['Singapore'] },

  // Middle East
  { code: 'AE', name: 'United Arab Emirates', terms: ['United Arab Emirates', 'UAE', 'Dubai', 'Abu Dhabi'] },
  { code: 'SA', name: 'Saudi Arabia', terms: ['Saudi Arabia', 'Riyadh', 'Jeddah'] },
  { code: 'TR', name: 'Turkey', terms: ['Turkey', 'Türkiye', 'Istanbul', 'Ankara'] },
  { code: 'IL', name: 'Israel', terms: ['Israel', 'Tel Aviv'] },
  { code: 'IR', name: 'Iran', terms: ['Iran', 'Tehran'] },

  // Americas
  { code: 'US', name: 'United States', terms: ['United States', 'USA'] },
  { code: 'CA', name: 'Canada', terms: ['Canada', 'Toronto', 'Vancouver'] },
  { code: 'MX', name: 'Mexico', terms: ['Mexico', 'México'] },
  { code: 'BR', name: 'Brazil', terms: ['Brazil', 'Brasil', 'São Paulo'] },
  { code: 'AR', name: 'Argentina', terms: ['Argentina', 'Buenos Aires'] },
  { code: 'CO', name: 'Colombia', terms: ['Colombia', 'Bogotá', 'Medellín'] },
  { code: 'CL', name: 'Chile', terms: ['Chile', 'Santiago'] },
  { code: 'PE', name: 'Peru', terms: ['Peru', 'Lima'] },

  // Europe
  { code: 'GB', name: 'United Kingdom', terms: ['United Kingdom', 'UK', 'England', 'London', 'Scotland'] },
  { code: 'DE', name: 'Germany', terms: ['Germany', 'Deutschland', 'Berlin', 'Munich'] },
  { code: 'FR', name: 'France', terms: ['France', 'Paris'] },
  { code: 'ES', name: 'Spain', terms: ['Spain', 'España', 'Madrid', 'Barcelona'] },
  { code: 'IT', name: 'Italy', terms: ['Italy', 'Italia', 'Milan', 'Rome'] },
  { code: 'NL', name: 'Netherlands', terms: ['Netherlands', 'Amsterdam'] },
  { code: 'PL', name: 'Poland', terms: ['Poland', 'Polska', 'Warsaw', 'Krakow'] },
  { code: 'SE', name: 'Sweden', terms: ['Sweden', 'Stockholm'] },
  { code: 'CH', name: 'Switzerland', terms: ['Switzerland', 'Zurich', 'Zürich'] },
  { code: 'PT', name: 'Portugal', terms: ['Portugal', 'Lisbon', 'Porto'] },
  { code: 'UA', name: 'Ukraine', terms: ['Ukraine', 'Kyiv', 'Kiev'] },
  { code: 'RO', name: 'Romania', terms: ['Romania', 'Bucharest'] },
  { code: 'RU', name: 'Russia', terms: ['Russia', 'Moscow', 'Saint Petersburg'] },
  { code: 'IE', name: 'Ireland', terms: ['Ireland', 'Dublin'] },
  { code: 'NO', name: 'Norway', terms: ['Norway', 'Oslo'] },
  { code: 'DK', name: 'Denmark', terms: ['Denmark', 'Copenhagen'] },
  { code: 'FI', name: 'Finland', terms: ['Finland', 'Helsinki'] },
  { code: 'BE', name: 'Belgium', terms: ['Belgium', 'Brussels'] },
  { code: 'AT', name: 'Austria', terms: ['Austria', 'Vienna'] },
  { code: 'GR', name: 'Greece', terms: ['Greece', 'Athens'] },
  { code: 'CZ', name: 'Czech Republic', terms: ['Czech Republic', 'Czechia', 'Prague'] },

  // Oceania
  { code: 'AU', name: 'Australia', terms: ['Australia', 'Sydney', 'Melbourne'] },
  { code: 'NZ', name: 'New Zealand', terms: ['New Zealand', 'Auckland'] },
];

export function flagEmoji(code: string): string {
  if (!/^[A-Za-z]{2}$/.test(code)) return '🌍';
  return String.fromCodePoint(...code.toUpperCase().split('').map((c) => 127397 + c.charCodeAt(0)));
}

export function findCountry(code: string): Country | undefined {
  return COUNTRIES.find((c) => c.code.toLowerCase() === code.toLowerCase());
}
