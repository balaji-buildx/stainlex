/**
 * The directory, inside a target's check-only config directory, that holds one compile unit per
 * README block (`readme/<n>.<ext>`). Never inside the SDK, which ships without them (OD-61).
 *
 * @remarks
 * Shared by the artefacts that build the units, the target whose check-only config compiles them,
 * and core, which writes them and reads the compiler's findings back.
 */
export const readmeUnitDirectory = 'readme';
