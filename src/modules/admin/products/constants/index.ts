export const productsPath = '/admin/products';
export const maxProductImages = 8;
export const maxProductImageBytes = 5 * 1024 * 1024;
export const maxVariantCombinations = 100;
export const productPageSize = 10;
export const productSellers = [
  { id: 'seller-techorbit', name: 'Arjun Mehta', store: 'TechOrbit' },
  { id: 'seller-urban-thread', name: 'Neha Kapoor', store: 'Urban Thread' },
  { id: 'seller-casa-collective', name: 'Siddharth Rao', store: 'Casa Collective' },
  { id: 'seller-pure-ritual', name: 'Tara Nair', store: 'Pure Ritual' },
  { id: 'seller-motion-studio', name: 'Kabir Singh', store: 'Motion Studio' },
  { id: 'seller-daily-pantry', name: 'Riya Das', store: 'Daily Pantry' },
] as const;
