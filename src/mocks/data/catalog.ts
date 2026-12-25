export const categories = [
  'Electronics',
  'Fashion',
  'Home & Living',
  'Beauty & Personal Care',
  'Sports',
  'Grocery',
];

export const sellers = [
  { name: 'Arjun Mehta', store: 'TechOrbit', rating: 4.9 },
  { name: 'Neha Kapoor', store: 'Urban Thread', rating: 4.8 },
  { name: 'Siddharth Rao', store: 'Casa Collective', rating: 4.8 },
  { name: 'Tara Nair', store: 'Pure Ritual', rating: 4.7 },
  { name: 'Kabir Singh', store: 'Motion Studio', rating: 4.8 },
  { name: 'Riya Das', store: 'Daily Pantry', rating: 4.6 },
  { name: 'Meera Joshi', store: 'Case & Co.', rating: 4.5 },
  { name: 'Ishaan Shah', store: 'Carry Common', rating: 4.3 },
  { name: 'Farah Ali', store: 'Breeze Supply', rating: 4.7 },
];

export const products = [
  { name: 'Studio Wireless Headphones', price: 3499, category: 0, sku: 'EL-1042', threshold: 12 },
  { name: 'Stride Everyday Sneakers', price: 2199, category: 1, sku: 'FA-2063', threshold: 10 },
  { name: 'Terra Table Lamp', price: 1599, category: 2, sku: 'HL-3021', threshold: 8 },
  { name: 'Glow Barrier Serum', price: 899, category: 3, sku: 'BE-4055', threshold: 15 },
  { name: 'Form Grip Yoga Mat', price: 1199, category: 4, sku: 'SP-5072', threshold: 10 },
  { name: 'Harvest Blend Coffee', price: 599, category: 5, sku: 'GR-6084', threshold: 18 },
  { name: 'Axis Watch', price: 4999, category: 0, sku: 'EL-1091', threshold: 7 },
  { name: 'Canvas Market Tote', price: 749, category: 1, sku: 'FA-2093', threshold: 10 },
  { name: 'Flow Insulated Bottle', price: 1299, category: 4, sku: 'SP-5095', threshold: 12 },
];

// Existing dashboard fixtures have no attribute assignments. Future mock product records can provide these references.
export const productAttributeReferences: {
  sku: string;
  attributeId: string;
  valueIds: string[];
}[] = [];

export const cities = [
  'Mumbai',
  'Bengaluru',
  'Delhi',
  'Pune',
  'Hyderabad',
  'Chennai',
  'Kolkata',
  'Jaipur',
];
export const firstNames = [
  'Aarav',
  'Ananya',
  'Ishaan',
  'Avni',
  'Vihaan',
  'Priya',
  'Aditya',
  'Meera',
  'Rohan',
  'Diya',
  'Rahul',
  'Sana',
  'Arjun',
  'Kavya',
  'Dev',
  'Riya',
];
export const lastNames = [
  'Sharma',
  'Patel',
  'Mehta',
  'Rao',
  'Kapoor',
  'Nair',
  'Shah',
  'Iyer',
  'Singh',
  'Gupta',
  'Sen',
  'Desai',
  'Khan',
  'Joshi',
  'Das',
  'Menon',
];
export const approvalSellers = [
  'Northstar Goods',
  'Paper & Pine',
  'Kochi Craft Co.',
  'Fieldwork Studio',
  'Mono Market',
  'The Good Pantry',
];
export const approvalProducts = [
  'Sora Travel Backpack',
  'Clay Serving Set',
  'Studio Desk Mat',
  'Cedar Desk Organizer',
  'Peak Running Cap',
  'Solstice Linen Throw',
];
export const supportSubjects = [
  'Delivery address correction',
  'Invoice copy requested',
  'Return pickup follow-up',
  'Payment confirmation request',
  'Damaged parcel reported',
  'Exchange eligibility',
];
