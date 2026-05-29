export type WizardState =
  | 'idle'
  | 'resolving'
  | 'mapping'
  | 'committing'
  | 'committed'
  | 'error';
