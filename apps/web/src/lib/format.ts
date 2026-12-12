export function sexText(sex?: string | null) {
  return sex === 'MALE' ? '♂ Male' : sex === 'FEMALE' ? '♀ Female' : 'Sex unknown';
}

export function sexPillClass(sex?: string | null) {
  return sex === 'MALE' ? 'pill-male' : sex === 'FEMALE' ? 'pill-female' : '';
}
