export const brandsPath = '/admin/brands';
export const brandSorts = [
  'name',
  'code',
  'categoryNames',
  'country',
  'totalProducts',
  'displayOrder',
  'featured',
  'active',
  'updatedAt',
] as const;
export const brandActions = ['activate', 'deactivate', 'feature', 'unfeature', 'delete'] as const;
export const brandActionLabels = {
  activate: 'Activate',
  deactivate: 'Deactivate',
  feature: 'Mark as featured',
  unfeature: 'Remove featured status',
  delete: 'Delete',
} as const;
