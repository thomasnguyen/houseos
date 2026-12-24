// Says what is wrong with a value, going by a Convex validator, the way Convex itself does: a wrong type, a missing field or an unknown one.
// null: nothing is. For tests that run without a Convex. tools/play-convex.mjs asks a real one.
export function wrongWith(validator, value, at = 'it') {
  const { kind } = validator;
  if (value === undefined) return validator.isOptional === 'optional' ? null : `${at} is missing`;
  if (kind === 'any') return null;
  if (kind === 'union') {
    const all = validator.members.map((member) => wrongWith(member, value, at));
    return all.includes(null) ? null : all.join(', or ');
  }
  if (kind === 'literal') return value === validator.value ? null : `${at} is not ${validator.value}`;
  if (kind === 'null') return value === null ? null : `${at} is not null`;
  if (kind === 'array') {
    if (!Array.isArray(value)) return `${at} is not a list`;
    return first(value.map((v, k) => wrongWith(validator.element, v, `${at}[${k}]`)));
  }
  if (kind === 'object') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return `${at} is not an object`;
    const unknown = Object.keys(value).find((key) => value[key] !== undefined && !(key in validator.fields));
    if (unknown) return `${at}.${unknown} is not known`;
    return first(
      Object.entries(validator.fields).map(([key, field]) => wrongWith(field, value[key], `${at}.${key}`)),
    );
  }
  const type = { string: 'string', float64: 'number', boolean: 'boolean' }[kind];
  if (!type) throw new Error('validate.mjs does not know ' + kind);
  return typeof value === type ? null : `${at} is not a ${type}`;
}
const first = (list) => list.find(Boolean) ?? null;
