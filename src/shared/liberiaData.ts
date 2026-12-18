export type RoleCode =
  | 'farmer'
  | 'buyer'
  | 'transporter'
  | 'cooperative'
  | 'supplier'
  | 'extension_officer'
  | 'warehouse_operator'
  | 'county_admin'
  | 'super_admin';

export interface RoleMeta {
  code: RoleCode;
  name: string;
  shortLabel: string;
  description: string;
  requiresApproval: boolean;
  isAdmin: boolean;
  publicRegistrationAllowed: boolean;
}

export const PLATFORM_ROLES: RoleMeta[] = [
  {
    code: 'farmer',
    name: 'Farmer',
    shortLabel: 'Farmer',
    description: 'Smallholder or commercial farmer managing farms, crops, and produce listings.',
    requiresApproval: true,
    isAdmin: false,
    publicRegistrationAllowed: true,
  },
  {
    code: 'buyer',
    name: 'Buyer',
    shortLabel: 'Buyer',
    description: 'Wholesale buyer, processor, grocer, or institutional produce purchaser.',
    requiresApproval: true,
    isAdmin: false,
    publicRegistrationAllowed: true,
  },
  {
    code: 'transporter',
    name: 'Transporter',
    shortLabel: 'Transporter',
    description: 'Transport operator moving agricultural produce from county hubs to markets.',
    requiresApproval: true,
    isAdmin: false,
    publicRegistrationAllowed: true,
  },
  {
    code: 'cooperative',
    name: 'Cooperative',
    shortLabel: 'Cooperative',
    description: 'Farmer cooperative aggregating member harvests and coordinating collective sales.',
    requiresApproval: true,
    isAdmin: false,
    publicRegistrationAllowed: true,
  },
  {
    code: 'supplier',
    name: 'Agricultural Supplier',
    shortLabel: 'Agri Supplier',
    description: 'Supplier of seeds, fertilizers, tools, animal feed, and agricultural equipment.',
    requiresApproval: true,
    isAdmin: false,
    publicRegistrationAllowed: true,
  },
  {
    code: 'extension_officer',
    name: 'Extension Officer',
    shortLabel: 'Extension Partner',
    description: 'Agricultural extension specialist provisioned by platform administrators to support county farmers.',
    requiresApproval: true,
    isAdmin: false,
    publicRegistrationAllowed: false,
  },
  {
    code: 'warehouse_operator',
    name: 'Warehouse Operator',
    shortLabel: 'Warehouse',
    description: 'Storage facility operator provisioned to manage intake grading, weight verification, and dispatches.',
    requiresApproval: true,
    isAdmin: false,
    publicRegistrationAllowed: false,
  },
  {
    code: 'county_admin',
    name: 'County Administrator',
    shortLabel: 'County Admin',
    description: 'Authorized county-level coordinator provisioned by Super Admin with explicit county assignment.',
    requiresApproval: true,
    isAdmin: true,
    publicRegistrationAllowed: false,
  },
  {
    code: 'super_admin',
    name: 'Super Administrator',
    shortLabel: 'Super Admin',
    description: 'Platform administrator with full oversight, approval, and audit authority.',
    requiresApproval: false,
    isAdmin: true,
    publicRegistrationAllowed: false,
  },
];

export interface CountySeed {
  slug: string;
  name: string;
  capital: string;
  region: string;
  isInitialFocus: boolean;
  districts: string[];
  localities: Array<{ name: string; district: string; type: string }>;
}

export const LIBERIA_COUNTIES: CountySeed[] = [
  {
    slug: 'nimba',
    name: 'Nimba',
    capital: 'Sanniquellie',
    region: 'North-Central',
    isInitialFocus: true,
    districts: ['Sanniquellie-Mahn', 'Gbehlay-Geh', 'Tappita', 'Zoe-Geh', 'Saclapea-Mahn', 'Yarmein'],
    localities: [
      { name: 'Ganta', district: 'Sanniquellie-Mahn', type: 'Market Hub' },
      { name: 'Sanniquellie', district: 'Sanniquellie-Mahn', type: 'County Capital' },
      { name: 'Saclapea', district: 'Saclapea-Mahn', type: 'Trading Town' },
      { name: 'Karnplay', district: 'Gbehlay-Geh', type: 'Farming Center' },
      { name: 'Bahn', district: 'Zoe-Geh', type: 'Farming Center' },
      { name: 'Tappita', district: 'Tappita', type: 'Regional Hub' },
    ],
  },
  {
    slug: 'bong',
    name: 'Bong',
    capital: 'Gbarnga',
    region: 'North-Central',
    isInitialFocus: true,
    districts: ['Jorquelleh', 'Suakoko', 'Salala', 'Sanoyea', 'Fuamah', 'Zota'],
    localities: [
      { name: 'Gbarnga', district: 'Jorquelleh', type: 'County Capital' },
      { name: 'Suakoko', district: 'Suakoko', type: 'Agricultural Research Hub' },
      { name: 'Totota', district: 'Salala', type: 'Market Junction' },
      { name: 'Salala', district: 'Salala', type: 'Trading Town' },
      { name: 'Phebe', district: 'Suakoko', type: 'Community Center' },
    ],
  },
  {
    slug: 'montserrado',
    name: 'Montserrado',
    capital: 'Bensonville',
    region: 'South-Central',
    isInitialFocus: false,
    districts: ['Greater Monrovia', 'Careysburg', 'Todee', 'St. Paul River'],
    localities: [
      { name: 'Red Light Market (Paynesville)', district: 'Greater Monrovia', type: 'National Terminal Market' },
      { name: 'Monrovia Port Corridor', district: 'Greater Monrovia', type: 'Export Terminal' },
      { name: 'Careysburg', district: 'Careysburg', type: 'Peri-Urban Belt' },
    ],
  },
  {
    slug: 'lofa',
    name: 'Lofa',
    capital: 'Voinjama',
    region: 'North-Central',
    isInitialFocus: false,
    districts: ['Voinjama', 'Kolahun', 'Foya', 'Zorzor', 'Salayea'],
    localities: [
      { name: 'Voinjama', district: 'Voinjama', type: 'County Capital' },
      { name: 'Foya', district: 'Foya', type: 'Rice & Cocoa Belt' },
      { name: 'Zorzor', district: 'Zorzor', type: 'Trading Town' },
    ],
  },
  {
    slug: 'margibi',
    name: 'Margibi',
    capital: 'Kakata',
    region: 'South-Central',
    isInitialFocus: false,
    districts: ['Kakata', 'Firestone', 'Mambah-Kaba', 'Gibi'],
    localities: [
      { name: 'Kakata', district: 'Kakata', type: 'County Capital' },
      { name: 'Harbel', district: 'Firestone', type: 'Agro-Industrial Corridor' },
    ],
  },
  {
    slug: 'grand-bassa',
    name: 'Grand Bassa',
    capital: 'Buchanan',
    region: 'South-Central',
    isInitialFocus: false,
    districts: ['Buchanan', 'District #1', 'District #2', 'District #3', 'District #4'],
    localities: [
      { name: 'Buchanan', district: 'Buchanan', type: 'Port & County Capital' },
      { name: 'Compound #3', district: 'District #3', type: 'Farming Center' },
    ],
  },
  {
    slug: 'bomi',
    name: 'Bomi',
    capital: 'Tubmanburg',
    region: 'North-Western',
    isInitialFocus: false,
    districts: ['Dewoin', 'Klay', 'Senjeh', 'Suehn Mecca'],
    localities: [{ name: 'Tubmanburg', district: 'Senjeh', type: 'County Capital' }],
  },
  {
    slug: 'grand-cape-mount',
    name: 'Grand Cape Mount',
    capital: 'Robertsport',
    region: 'North-Western',
    isInitialFocus: false,
    districts: ['Garwula', 'Gola Konneh', 'Porkpa', 'Tewor'],
    localities: [{ name: 'Robertsport', district: 'Garwula', type: 'County Capital' }],
  },
  {
    slug: 'gbarpolu',
    name: 'Gbarpolu',
    capital: 'Bopolu',
    region: 'North-Western',
    isInitialFocus: false,
    districts: ['Bopolu', 'Belleh', 'Bokomu', 'Kongba'],
    localities: [{ name: 'Bopolu', district: 'Bopolu', type: 'County Capital' }],
  },
  {
    slug: 'grand-gedeh',
    name: 'Grand Gedeh',
    capital: 'Zwedru',
    region: 'South-Eastern',
    isInitialFocus: false,
    districts: ['Tchien', 'Gbarzon', 'Konobo'],
    localities: [{ name: 'Zwedru', district: 'Tchien', type: 'County Capital' }],
  },
  {
    slug: 'grand-kru',
    name: 'Grand Kru',
    capital: 'Barclayville',
    region: 'South-Eastern',
    isInitialFocus: false,
    districts: ['Barclayville', 'Buah', 'Sasstown'],
    localities: [{ name: 'Barclayville', district: 'Barclayville', type: 'County Capital' }],
  },
  {
    slug: 'maryland',
    name: 'Maryland',
    capital: 'Harper',
    region: 'South-Eastern',
    isInitialFocus: false,
    districts: ['Harper', 'Pleebo/Sodoken', 'Karluway'],
    localities: [
      { name: 'Harper', district: 'Harper', type: 'County Capital' },
      { name: 'Pleebo', district: 'Pleebo/Sodoken', type: 'Market Hub' },
    ],
  },
  {
    slug: 'river-cess',
    name: 'River Cess',
    capital: 'Cestos City',
    region: 'South-Central',
    isInitialFocus: false,
    districts: ['Central River Cess', 'Doedain', 'Timbo'],
    localities: [{ name: 'Cestos City', district: 'Central River Cess', type: 'County Capital' }],
  },
  {
    slug: 'river-gee',
    name: 'River Gee',
    capital: 'Fish Town',
    region: 'South-Eastern',
    isInitialFocus: false,
    districts: ['Gbeapo', 'Webbo', 'Potupo'],
    localities: [{ name: 'Fish Town', district: 'Gbeapo', type: 'County Capital' }],
  },
  {
    slug: 'sinoe',
    name: 'Sinoe',
    capital: 'Greenville',
    region: 'South-Eastern',
    isInitialFocus: false,
    districts: ['Greenville', 'Butaw', 'Kpanyan'],
    localities: [{ name: 'Greenville', district: 'Greenville', type: 'Port & County Capital' }],
  },
];

export function getRoleMeta(code?: string | null): RoleMeta {
  return PLATFORM_ROLES.find((r) => r.code === code) ?? PLATFORM_ROLES[0];
}

export const AGRIBUSINESS_CATEGORIES = [
  'Agricultural buyers',
  'Produce wholesalers',
  'Food processors',
  'Agricultural retailers',
  'Restaurants and institutional buyers',
  'Agricultural service companies',
  'Produce aggregators',
  'Other relevant agribusiness organizations',
] as const;

export const MARKET_PRICE_CATEGORIES = [
  { slug: 'rice', label: 'Rice' },
  { slug: 'cassava', label: 'Cassava' },
  { slug: 'corn', label: 'Corn' },
  { slug: 'cocoa', label: 'Cocoa' },
  { slug: 'coffee', label: 'Coffee' },
  { slug: 'oil-palm', label: 'Oil palm' },
  { slug: 'plantain', label: 'Plantain' },
  { slug: 'banana', label: 'Banana' },
  { slug: 'yam', label: 'Yam' },
  { slug: 'vegetables', label: 'Vegetables' },
  { slug: 'pepper', label: 'Pepper' },
  { slug: 'fruits', label: 'Fruits' },
  { slug: 'poultry', label: 'Poultry' },
  { slug: 'fish', label: 'Fish' },
  { slug: 'livestock', label: 'Livestock' },
] as const;

