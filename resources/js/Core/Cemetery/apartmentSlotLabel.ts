export function tierLabel(floor: number) {
    let tier = '';
    for (let n = Math.trunc(floor); Number.isFinite(n) && n > 0; n = Math.floor((n - 1) / 26)) {
        tier = String.fromCharCode(65 + ((n - 1) % 26)) + tier;
    }
    return tier;
}

export function buildApartmentSlotName(
    apartmentName: string,
    floor: number,
    rowPrefix: string,
    row: number,
    nichePrefix: string,
    niche: number,
    nichePadding: number | '',
    multipleRows: boolean,
) {
    const tier = tierLabel(floor);
    const rowCode = rowPrefix.trim().toUpperCase() + row;
    const position = nichePrefix.trim().toUpperCase() + String(niche).padStart(Number(nichePadding), '0');
    const code = multipleRows || rowCode !== 'R1' ? rowCode + '-' + position : position.replace(/^N(?=[0-9]+$)/, '');
    return apartmentName.trim().toUpperCase() + ' · ' + tier + '-' + code;
}
