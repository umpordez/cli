export function withoutAccents(text) {
    return text.normalize('NFD').replace(/\p{M}/gu, '');
}

export const asHexColor = text => `#${text.replace('#', '')}`;
