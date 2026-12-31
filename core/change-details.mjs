import { FLAGS, VALIDATORS, resolveDetails } from './details.mjs';

export const FIXED = new Set(['slug', 'out', 'db-name']);

export const SETTABLE = Object.fromEntries(
    Object.entries(FLAGS).filter(([key]) => !FIXED.has(key))
);

export const showValue = value => [value].flat().join(',');

function defaults(details) {
    const {
        name, slug, domain, components, mobileStarter, webPort
    } = details;
    return resolveDetails({
        name, slug, domain, components, mobileStarter, webPort
    });
}

export function changeDetail(details, key, value) {
    const detail = SETTABLE[key];
    if (!detail) {
        return { error: `Unknown key: ${key}` };
    }
    const valid = VALIDATORS[detail](value);
    if (valid !== true) {
        return { error: `${key}: ${valid}` };
    }
    const next = resolveDetails({ ...details, [detail]: value });
    const before = defaults(details);
    const after = defaults(next);
    for (const k of Object.keys(after)) {
        if (k !== detail && showValue(details[k]) === showValue(before[k])) {
            next[k] = after[k];
        }
    }
    return next;
}

export function changesOf(current, details) {
    return Object.keys(details).filter(k => k !== 'outputDir'
        && showValue(details[k]) !== showValue(current[k] ?? ''));
}
