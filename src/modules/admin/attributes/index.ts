export { default as AttributesPage } from './pages/AttributesPage';
export { default as AttributeEditorPage } from './pages/AttributeEditorPage';
export { default as AttributeDetailsPage } from './pages/AttributeDetailsPage';
export { default as GroupsPage } from './pages/GroupsPage';
export { default as GroupEditorPage } from './pages/GroupEditorPage';
export { default as ValuesPage } from './pages/ValuesPage';
export { default as CategoryMappingPage } from './pages/CategoryMappingPage';
export { default as VariantConfigurationPage } from './pages/VariantConfigurationPage';
export { DynamicField } from './components/attributes/DynamicField';
export { ProductFormPreview } from './components/category-mapping/ProductFormPreview';
export { attributeService } from './services/attributes';
export { attributeQueries } from './hooks/use-attributes';
export {
  validateProductField,
  fieldDefault,
  generateCombinations,
  combinationCount,
} from './utils/domain';
export type {
  AttributeRecord,
  AttributeValue,
  EffectiveAttribute,
  ProductFieldValue,
  VariantChoice,
  VariantCombination,
  VariantDraft,
} from './types';
