// Offre collée dans l'analyseur ATS, gardée dans le navigateur (la page Lettre peut la reprendre)
export const CLE_OFFRE = 'cvstudio.v3.offre';
export const CLE_INTITULE = 'cvstudio.v3.intituleOffre';

/** En dessous, le texte est trop court pour être analysé */
export const LONGUEUR_MIN_OFFRE = 80;

export const lireLocal = (cle: string) => { try { return localStorage.getItem(cle) ?? ''; } catch { return ''; } };
