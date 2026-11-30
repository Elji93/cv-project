// ============================================================================
//  Lettre adaptée à l'offre : mots-clés communs entre l'offre et le CV, et
//  éléments du CV à citer (ceux qui répondent à l'offre en premier).
//  Même dictionnaire que l'analyseur ATS ; tout est calculé dans le navigateur.
// ============================================================================
import type { CV, EquivalencePerso } from '../types';
import { competencesCitables, missionsCitables, type MissionCitable } from './brouillon';
import { LONGUEUR_MIN_OFFRE } from './offreAnalyseur';
import { contient, normaliser } from './ats/normalisation';
import { analyserCv } from './ats/scoring';

export interface AnalyseOffreLettre {
  langueOffre: 'fr' | 'en';
  /** Dans l'offre et dans le CV ; « cite » : déjà dans la lettre */
  communs: { terme: string; termes: string[]; cite: boolean }[];
  /** Dans l'offre mais pas dans le CV */
  absents: string[];
}

/** null si l'offre est trop courte. Les simples expressions fréquentes de l'offre sont laissées de côté. */
export function analyserOffreLettre(cv: CV, offre: string, texteLettre: string, perso: EquivalencePerso[] = []): AnalyseOffreLettre | null {
  if (offre.trim().length < LONGUEUR_MIN_OFFRE) return null;
  const r = analyserCv(cv, offre, '', true, perso);
  const lettreN = normaliser(texteLettre);
  const cles = r.motsCles.filter(k => k.categorie !== 'Offre').sort((a, b) => b.poids - a.poids);
  return {
    langueOffre: r.langueOffre,
    communs: cles.filter(k => k.ou !== 'absent').map(k => ({
      terme: k.termeOffre, termes: k.termes, cite: [k.termeOffre, ...k.termes].some(t => contient(lettreN, t)),
    })),
    absents: cles.filter(k => k.ou === 'absent').map(k => k.termeOffre),
  };
}

export interface ElementsCitables {
  competences: { texte: string; liens: number }[];
  missions: (MissionCitable & { liens: number })[];
}

/** Compétences et missions du CV ; « liens » = nombre de mots-clés de l'offre qu'elles contiennent (les plus liées d'abord) */
export function elementsCitables(cv: CV, analyse: AnalyseOffreLettre | null): ElementsCitables {
  const liens = (texte: string) => {
    const n = normaliser(texte);
    return (analyse?.communs ?? []).filter(k => k.termes.some(t => contient(n, t))).length;
  };
  return {
    competences: competencesCitables(cv).map(texte => ({ texte, liens: liens(texte) })).sort((a, b) => b.liens - a.liens),
    missions: missionsCitables(cv).map(m => ({ ...m, liens: liens(m.texte) })).sort((a, b) => b.liens - a.liens),
  };
}
