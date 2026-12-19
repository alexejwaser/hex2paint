// STUB — owned by the color/io agent.
import type { ParsedColor } from '../types';

/** Read a swatch file: Adobe .ase, Photoshop .aco, GIMP .gpl, plain text/CSV/JSON lists of colours. */
export function parseSwatchFile(file: File): Promise<ParsedColor[]> { void file; throw new Error('not implemented'); }
/** Build an Adobe Swatch Exchange (.ase) file. */
export function writeASE(colors: ParsedColor[], groupName?: string): Blob { void colors; void groupName; throw new Error('not implemented'); }
