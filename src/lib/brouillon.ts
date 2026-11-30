// ============================================================================
//  Brouillon de la lettre (Vous / Moi / Nous), adapté au contrat recherché et au CV.
//  Rien n'est inventé : on cite le CV tel quel, et ce qui demande une vraie
//  formulation reste entre [crochets], à compléter avant l'envoi.
//  Les phrases sont neutres (ni « diplômé » ni « diplômée »).
// ============================================================================
import type { ContratLettre, CV, Experience, Formation, LettreMotivation, Periode } from '../types';
import { VERBES_ACTION_EN, VERBES_ACTION_FR } from '../data/verbesAction';
import { affichees } from './cv';
import { phraseRqthLettre, rqthDansLettre } from './rqth';

export type InfosBrouillon = Pick<LettreMotivation, 'entreprise' | 'poste'>
  & Partial<Pick<LettreMotivation, 'contrat' | 'spontanee' | 'competencesChoisies' | 'missionsChoisies'>>;

/** Contrat visé : celui de la lettre, sinon alternance si le CV indique un rythme, sinon emploi */
export const contratLettre = (cv: CV, l: { contrat?: ContratLettre }): ContratLettre =>
  l.contrat ?? (cv.donnees.rythmeAlternance.trim() ? 'alternance' : 'emploi');

/** « de » + voyelle -> « d’ » : « de Contrôleur », « d’Analyste » */
export const elision = (avant: string, mot: string) =>
  (/^[aeiouyhàâéèêîïôû]/i.test(mot) && /e$/.test(avant) ? `${avant.slice(0, -1)}’${mot}` : `${avant} ${mot}`);

/** « (ACME) », ou « – Groupe (CA 400 M€) » pour ne pas imbriquer des parenthèses ; rien si vide */
const precision = (t: string) => (!t.trim() ? '' : /[()]/.test(t) ? ` – ${t.trim()}` : ` (${t.trim()})`);

// ---------------------------------------------------------------------------
//  Ce qui est visible sur le CV (ni réserve, ni section masquée)
// ---------------------------------------------------------------------------
const visible = (cv: CV, cle: CV['ordreSections'][number]) => !cv.sectionsMasquees.includes(cle);
const experiencesVisibles = (cv: CV) => (visible(cv, 'experiences') ? affichees(cv.donnees.experiences) : []);
const formationsVisibles = (cv: CV) => (visible(cv, 'formations') ? affichees(cv.donnees.formations) : []);

export const competencesCitables = (cv: CV): string[] => (visible(cv, 'competences')
  ? [...new Set(affichees(cv.donnees.competences).flatMap(g => g.elements).map(e => e.trim()).filter(Boolean))] : []);

export interface MissionCitable { id: string; texte: string; experience: Experience }
export const missionsCitables = (cv: CV): MissionCitable[] => experiencesVisibles(cv)
  .flatMap(experience => experience.puces.filter(p => p.texte.trim()).map(p => ({ id: p.id, texte: p.texte.trim(), experience })));

// ---------------------------------------------------------------------------
//  Formation : à venir, en cours, ou on ne sait pas (phrase valable dans tous les cas)
// ---------------------------------------------------------------------------
export function etatFormation(p: Periode, jour = new Date()): 'aVenir' | 'enCours' | 'autre' {
  const an = jour.getFullYear();
  const mois = `${an}-${String(jour.getMonth() + 1).padStart(2, '0')}`;
  // année seule : on ne tranche que si elle est postérieure à l'année en cours
  const apres = (d: string) => (d.length === 4 ? +d > an : d > mois);
  if (p.debut && apres(p.debut)) return 'aVenir';
  if (p.enCours || (p.fin && (apres(p.fin) || p.fin === mois))) return 'enCours';
  return 'autre';
}

function phraseFormation(cv: CV, jour: Date): string {
  const liste = formationsVisibles(cv).filter(f => f.diplome.trim());
  const f: Formation | undefined = liste.find(x => etatFormation(x.periode, jour) === 'enCours') ?? liste[0];
  if (!f) return '';
  const en = cv.langue === 'en';
  const ecole = precision(f.etablissement);
  const nom = en ? `“${f.diplome.trim()}”${ecole}` : `« ${f.diplome.trim()} »${ecole}`;
  const etat = etatFormation(f.periode, jour);
  if (en) {
    if (etat === 'enCours') return `I am currently enrolled in the programme ${nom}.`;
    if (etat === 'aVenir') return `I am about to start the programme ${nom}.`;
    return `My training, ${nom}, gives me [the knowledge that is useful for this position].`;
  }
  if (etat === 'enCours') return `Je suis actuellement en formation : ${nom}.`;
  if (etat === 'aVenir') return `Je vais suivre la formation ${nom}.`;
  return `Ma formation ${nom} m’apporte [les connaissances utiles pour ce poste].`;
}

// ---------------------------------------------------------------------------
//  Missions : « Audité les comptes » -> « j’ai audité les comptes »
// ---------------------------------------------------------------------------
const PARTICIPES_SANS_E = /^(conduit|construit|conçu|réduit|établi|saisi|mis|vendu|conclu|accueilli|entretenu|fourni|obtenu|atteint|servi|réussi|promu|maintenu|résolu|durci)$/;

/** Suite de « j’ai… » / « I … » si la mission commence par un verbe au passé, sinon null (« Gestion de la paie ») */
export function missionEnVerbe(texte: string, langue: CV['langue']): string | null {
  const t = texte.trim().replace(/[\s.;]+$/, '');
  const premier = (t.split(/\s+/)[0] ?? '').toLowerCase().normalize('NFC');
  const base = premier.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const ok = langue === 'en'
    ? VERBES_ACTION_EN.includes(base)
    : PARTICIPES_SANS_E.test(premier) || (premier.endsWith('é') && VERBES_ACTION_FR.includes(base));
  return ok ? t.charAt(0).toLowerCase() + t.slice(1) : null;
}

/** Les crochets servent à marquer les passages à compléter : on n'en laisse pas dans le texte cité */
const sansCrochets = (t: string) => t.replace(/\[/g, '(').replace(/\]/g, ')').replace(/\s+/g, ' ').replace(/[\s.;]+$/, '');

function phrasesExperience(cv: CV, e: Experience, missions: string[]): string {
  const en = cv.langue === 'en';
  const poste = e.poste.trim(), ent = e.entreprise.trim();
  const nom = poste ? (en ? `“${poste}”` : `« ${poste} »`) + precision(ent) : precision(ent).trim();
  const debut = en ? `During my experience${nom ? ` ${nom}` : ''}, ` : `Lors de mon expérience${nom ? ` ${nom}` : ''}, `;
  if (!missions.length) return `${debut}${en ? 'I [main achievement, with a figure]' : 'j’ai [réalisation principale, avec un chiffre]'}.`;
  return missions.map((m, i) => {
    const verbe = missionEnVerbe(sansCrochets(m), cv.langue);
    const aReformuler = en ? `[turn this task into a sentence: ${sansCrochets(m)}]` : `[mission à transformer en phrase : ${sansCrochets(m)}]`;
    if (i === 0) return `${debut}${verbe ? `${en ? 'I' : 'j’ai'} ${verbe}` : aReformuler}.`;
    return `${verbe ? `${en ? 'I also' : 'J’ai également'} ${verbe}` : aReformuler}.`;
  }).join(' ');
}

const phraseCompetences = (cv: CV, liste: string[]) => (!liste.length ? ''
  : cv.langue === 'en' ? `My skills include: ${liste.join(', ')}.` : `Mes compétences comprennent notamment : ${liste.join(', ')}.`);

/** Compétences et missions cochées, encore visibles sur le CV (dans l'ordre du CV) */
export function choixValides(cv: CV, l: Pick<InfosBrouillon, 'competencesChoisies' | 'missionsChoisies'>) {
  return {
    competences: competencesCitables(cv).filter(c => l.competencesChoisies?.includes(c)),
    missions: missionsCitables(cv).filter(m => l.missionsChoisies?.includes(m.id)),
  };
}

/** Phrases tirées des seuls éléments cochés (pour les ajouter à une lettre déjà écrite) ; vide si rien n'est coché */
export function phrasesChoisies(cv: CV, l: Pick<InfosBrouillon, 'competencesChoisies' | 'missionsChoisies'>): string {
  const { competences, missions } = choixValides(cv, l);
  const experiences = [...new Set(missions.map(m => m.experience))];
  return [
    ...experiences.map(e => phrasesExperience(cv, e, missions.filter(m => m.experience === e).map(m => m.texte))),
    phraseCompetences(cv, competences),
  ].filter(Boolean).join(' ');
}

// ---------------------------------------------------------------------------
//  Brouillon complet
// ---------------------------------------------------------------------------
function paragrapheVous(cv: CV, l: InfosBrouillon): string {
  const ent = l.entreprise.trim();
  const poste = l.poste.trim() || cv.donnees.infosPerso.titre.trim();
  const contrat = contratLettre(cv, l);
  if (cv.langue === 'en') {
    const chez = ent || '[company name]';
    const p = poste || '[job title]';
    const quoi = contrat === 'stage' ? `an internship${precision(p)}` : contrat === 'alternance' ? `a work-study position${precision(p)}` : `a position as ${p}`;
    const debut = l.spontanee ? `I am writing to ask whether ${chez} would consider my application for ${quoi}.`
      : `I am writing in response to your advertisement for ${quoi} at ${chez}.`;
    return `${debut} [What attracts you to ${ent || 'this company'}: a recent project, its sector, its values, its growth.]`;
  }
  const p = poste || '[intitulé du poste]';
  const chez = ent || '[nom de l’entreprise]';
  const contratDe = contrat === 'stage' ? `un stage${precision(p)}` : contrat === 'alternance' ? `une alternance${precision(p)}` : elision('un poste de', p);
  const debut = l.spontanee ? `Je vous adresse ma candidature spontanée chez ${chez}, pour ${contratDe}.`
    : contrat === 'stage' ? `Votre offre de stage${precision(p)} a retenu toute mon attention.`
      : contrat === 'alternance' ? `Votre offre d’alternance${precision(p)} a retenu toute mon attention.`
        : `Votre annonce pour le ${elision('poste de', p)} a retenu toute mon attention.`;
  return `${debut} [Ce qui vous attire ${ent ? `chez ${ent}` : 'dans cette entreprise'} : un projet récent, son secteur, ses valeurs, sa croissance.]`;
}

function paragrapheMoi(cv: CV, l: InfosBrouillon, jour: Date): string {
  const en = cv.langue === 'en';
  const { competences, missions } = choixValides(cv, l);
  const exp = experiencesVisibles(cv)[0];
  const experience = missions.length ? phrasesChoisies(cv, { missionsChoisies: l.missionsChoisies })
    : exp ? phrasesExperience(cv, exp, [])
      : en ? '[Describe a project or an experience related to the position.]' : '[Décrivez un projet ou une expérience en lien avec le poste.]';
  const lien = l.spontanee
    ? (en ? '[Link this to the company’s activities.]' : '[Reliez ces éléments aux activités de l’entreprise.]')
    : (en ? '[Link this to one or two requirements of the job offer.]' : '[Reliez ces éléments à une ou deux exigences de l’offre.]');
  return [phraseFormation(cv, jour), experience, phraseCompetences(cv, competences.length ? competences : competencesCitables(cv).slice(0, 3)), lien]
    .filter(Boolean).join(' ');
}

function paragrapheNous(cv: CV, l: InfosBrouillon): string {
  const contrat = contratLettre(cv, l);
  const rythme = contrat === 'alternance' ? cv.donnees.rythmeAlternance.trim().replace(/\.+$/, '') : '';
  if (cv.langue === 'en') {
    return [
      `At ${l.entreprise.trim() || '[company name]'}, I would like to contribute to [a project, a team goal, a need of the company].`,
      contrat === 'stage' ? 'I am available for an internship of [duration], starting in [month].' : contrat === 'alternance' ? 'I am available for a work-study contract starting in [month].' : '',
      rythme && `My work-study schedule: ${rythme}.`,
      'I would welcome the opportunity to discuss my application in an interview.',
    ].filter(Boolean).join(' ');
  }
  return [
    `Chez ${l.entreprise.trim() || '[nom de l’entreprise]'}, je souhaite contribuer à [un projet, un objectif de l’équipe, un besoin de l’entreprise].`,
    contrat === 'stage' ? 'Je recherche un stage de [durée], à partir de [mois].' : contrat === 'alternance' ? 'Je recherche une alternance à partir de [mois].' : '',
    rythme && `Mon rythme d’alternance : ${rythme}.`,
    'Je me tiens à votre disposition pour vous présenter ma motivation lors d’un entretien.',
  ].filter(Boolean).join(' ');
}

/** Brouillon en 3 temps (plus la phrase RQTH si elle est demandée), prérempli avec le CV */
export function brouillonLettre(cv: CV, l: InfosBrouillon, jour = new Date()): string {
  return [
    paragrapheVous(cv, l),
    paragrapheMoi(cv, l, jour),
    ...(rqthDansLettre(cv) ? [phraseRqthLettre(cv)] : []),
    paragrapheNous(cv, l),
  ].join('\n\n');
}
