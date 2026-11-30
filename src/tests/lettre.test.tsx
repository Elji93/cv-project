// Lettre de motivation : brouillon selon la situation, offre, écriture guidée, copie (données inventées)
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { cvExemple } from '../data/cvExemple';
import { GUIDE_LETTRE } from '../data/lettreGuidee';
import { brouillonLettre, etatFormation, missionEnVerbe, missionsCitables, phrasesChoisies } from '../lib/brouillon';
import {
  A_COMPLETER, ajouterParagraphe, changerMode, citeNom, copierLettre, corpsDepuisParties, definirCorps, definirPartie,
  entreprisesOubliees, lettreVierge, modifierAvecObjet, objetAuto, paragraphes, partiesDepuisCorps, verifierLettre,
} from '../lib/lettre';
import { analyserOffreLettre, elementsCitables } from '../lib/lettreOffre';
import { CLE_OFFRE } from '../lib/offreAnalyseur';
import { normaliserLettre } from '../store/migrations';
import { useAppStore } from '../store/useAppStore';
import { useDialogues } from '../store/dialogues';
import { PageLettre } from '../pages/PageLettre';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const JOUR = new Date(2026, 10, 30);
const O = { entreprise: 'ACME', poste: 'Analyste' };
const OFFRE = `Contrôleur de gestion H/F
Vos missions : reporting mensuel, analyse des écarts budgétaires.
Profil recherché : maîtrise de Power BI et de SAP exigée, anglais courant.`;

describe('brouillon', () => {
  it('accorde « de » et « d’ », sans crochets imbriqués même sans entreprise', () => {
    expect(brouillonLettre(cvExemple(), O, JOUR)).toContain('pour le poste d’Analyste a retenu');
    expect(brouillonLettre(cvExemple(), { ...O, poste: 'Contrôleur' }, JOUR)).toContain('le poste de Contrôleur');
    const vide = cvExemple();
    vide.donnees.infosPerso.titre = '';
    for (const langue of ['fr', 'en'] as const) {
      vide.langue = langue;
      const t = brouillonLettre(vide, { entreprise: '', poste: '' }, JOUR);
      expect(t).not.toMatch(/\[[^\]]*\[/);
      expect(t.replace(A_COMPLETER, '')).not.toMatch(/[[\]]/);
    }
  });

  it('phrases complètes avec une majuscule, avec ou sans formation, expérience et compétences', () => {
    for (const langue of ['fr', 'en'] as const) for (const sans of [[], ['formations'], ['experiences'], ['formations', 'experiences', 'competences']] as const) {
      const cv = cvExemple();
      cv.langue = langue;
      for (const k of sans) cv.donnees[k] = [];
      const p = paragraphes(brouillonLettre(cv, O, JOUR));
      expect(p).toHaveLength(3);
      for (const x of p) {
        expect(x).toMatch(/^[[A-ZÀ-Ý]/);
        expect(x).not.toMatch(/, \[(Votre|Your|Décrivez|Describe)|undefined| {2}|\.\.|[.] [a-zà-ÿ]/);
      }
    }
  });

  it('ne dit « actuellement » que si les dates de la formation le confirment', () => {
    const p = (debut: string, fin: string, enCours = false) => etatFormation({ debut, fin, enCours }, JOUR);
    expect([p('2023', '2025'), p('2024', '2026'), p('', ''), p('2024-09', '2026-10')]).toEqual(['autre', 'autre', 'autre', 'autre']);
    expect([p('2025', '2027'), p('2025-09', '2026-11'), p('2025', '', true)]).toEqual(['enCours', 'enCours', 'enCours']);
    expect(p('2027-01', '2028')).toBe('aVenir');
    const cv = cvExemple();
    expect(brouillonLettre(cv, O, JOUR)).not.toContain('actuellement');
    cv.donnees.formations[1].periode = { debut: '2025', fin: '2027', enCours: false };
    expect(brouillonLettre(cv, O, JOUR)).toContain(`actuellement en formation : « ${cv.donnees.formations[1].diplome} »`);
  });

  it('s’adapte au contrat et à la candidature spontanée', () => {
    const cv = cvExemple();
    cv.donnees.rythmeAlternance = '3 semaines / 1 semaine';
    expect(brouillonLettre(cv, O, JOUR)).toContain('Votre offre d’alternance (Analyste)');
    expect(brouillonLettre(cv, O, JOUR)).toContain('Mon rythme d’alternance : 3 semaines / 1 semaine.');
    const stage = brouillonLettre(cv, { ...O, contrat: 'stage', spontanee: true }, JOUR);
    expect(stage).toContain('candidature spontanée chez ACME, pour un stage (Analyste)');
    expect(stage).toContain('un stage de [durée]');
    expect(stage).not.toMatch(/annonce|offre|rythme/i);
    expect(brouillonLettre(cv, { ...O, contrat: 'emploi' }, JOUR)).not.toContain('alternance :');
  });

  it('n’imbrique pas de parenthèses', () => {
    const cv = cvExemple();
    cv.donnees.experiences[0].entreprise = 'Groupe (CA 400 M€)';
    const t = brouillonLettre(cv, { ...O, poste: 'Analyste (H/F)', contrat: 'stage' }, JOUR);
    expect(t).toContain('Votre offre de stage – Analyste (H/F) a retenu');
    expect(t).toContain('– Groupe (CA 400 M€), j’ai');
    expect(t).not.toMatch(/\([^()]*\(/);
  });

  it('transforme seulement les missions qui commencent par un verbe au passé', () => {
    expect(missionEnVerbe('Audité les comptes.', 'fr')).toBe('audité les comptes');
    expect(missionEnVerbe('Conçu un outil', 'fr')).toBe('conçu un outil');
    for (const t of ['Gestion de la paie', 'Sécurité du site', 'Programme de formation', 'Réalisée en équipe', 'En place depuis 2020']) expect(missionEnVerbe(t, 'fr'), t).toBeNull();
    expect(missionEnVerbe('Managed a team', 'en')).toBe('managed a team');
  });

  it('cite les choix de l’utilisatrice, jamais ce qui est masqué sur le CV', () => {
    const cv = cvExemple();
    const [a, b] = cv.donnees.experiences;
    b.puces[0].texte = 'Gestion [interne] des dossiers';
    const l = { ...O, competencesChoisies: ['IFRS', 'Inconnue'], missionsChoisies: [a.puces[0].id, b.puces[0].id] };
    const t = brouillonLettre(cv, l, JOUR);
    expect(t).toContain('j’ai audité les comptes annuels');
    expect(t).toContain('[mission à transformer en phrase : Gestion (interne) des dossiers]');
    expect(t).toContain('notamment : IFRS.');
    a.masquee = true;
    expect(phrasesChoisies(cv, l)).not.toContain('audité');
    cv.sectionsMasquees = ['experiences', 'competences'];
    expect(phrasesChoisies(cv, l)).toBe('');
    expect(missionsCitables(cv)).toEqual([]);
    expect(brouillonLettre(cv, l, JOUR)).toContain('[Décrivez un projet');
  });
});

describe('objet', () => {
  it('suit la situation, sans répéter le contrat', () => {
    const cv = cvExemple();
    expect(objetAuto(cv, 'Analyste', { contrat: 'stage' })).toBe('Candidature pour un stage : Analyste');
    expect(objetAuto(cv, 'Analyste', { contrat: 'alternance', spontanee: true })).toBe('Candidature spontanée en alternance : Analyste');
    expect(objetAuto(cv, 'Stagiaire RH', { contrat: 'stage' })).toBe('Candidature au poste de Stagiaire RH');
    cv.langue = 'en';
    expect(objetAuto(cv, 'Analyst', { contrat: 'stage' })).toBe('Application for an internship: Analyst');
  });

  it('un objet personnalisé n’est pas modifié ; celui d’une ancienne lettre suit toujours', () => {
    const cv = cvExemple();
    cv.donnees.rythmeAlternance = '3 j / 2 j';
    const ancienne = normaliserLettre({ poste: 'Analyste', objet: 'Candidature au poste d’Analyste' });
    modifierAvecObjet(cv, ancienne, x => { x.poste = 'Comptable'; });
    expect(ancienne.objet).toBe('Candidature en alternance : Comptable');
    const perso = { ...lettreVierge(cv, O), objet: 'Mon objet' };
    modifierAvecObjet(cv, perso, x => { x.contrat = 'stage'; });
    expect(perso.objet).toBe('Mon objet');
  });
});

describe('anciennes lettres et écriture guidée', () => {
  it('une ancienne lettre garde son texte, les nouveaux champs sont vides et les valeurs invalides ignorées', () => {
    const l = normaliserLettre({ id: 'x', corps: 'Un.\n\nDeux.' });
    expect(l).toMatchObject({ corps: 'Un.\n\nDeux.', spontanee: false, offre: '', competencesChoisies: [], missionsChoisies: [], anciennesEntreprises: [] });
    expect(l.parties).toBeUndefined();
    const abimee = normaliserLettre(JSON.parse('{"contrat":"autre","parties":{"vous":1},"missionsChoisies":[1,"a"]}'));
    expect(abimee.contrat).toBeUndefined();
    expect(abimee.parties).toBeUndefined();
    expect(abimee.missionsChoisies).toEqual(['a']);
  });

  it('les nouveaux champs survivent à une sauvegarde', () => {
    const l = { ...lettreVierge(cvExemple(), { ...O, offre: OFFRE }), spontanee: true, missionsChoisies: ['a'], anciennesEntreprises: ['Beta'], parties: { vous: 'a', moi: 'b', nous: 'c' } };
    expect(normaliserLettre(JSON.parse(JSON.stringify(l)))).toEqual(l);
  });

  it('changer de mode ne perd aucun paragraphe', () => {
    for (const corps of ['', 'A', 'A\n\nB', 'A\n\nB\n\nC', 'A\n\nB\n\nC\n\nD\n\nE']) {
      expect(corpsDepuisParties(partiesDepuisCorps(corps))).toBe(corps);
      const l = { ...lettreVierge(cvExemple()), corps };
      changerMode(l, true);
      changerMode(l, false);
      expect(l.corps).toBe(corps);
      expect('parties' in l).toBe(false);
    }
  });

  it('les parties et le corps restent toujours identiques', () => {
    const l = lettreVierge(cvExemple());
    changerMode(l, true);
    definirPartie(l, 'nous', 'Fin ');
    expect(l.parties?.nous).toBe('Fin '); // l'espace en cours de frappe est gardée
    expect(l.corps).toBe('Fin');
    definirCorps(l, 'A\n\nB\n\nC');
    ajouterParagraphe(l, 'Ajout');
    ajouterParagraphe(l, 'Ajout');
    expect(l.parties).toEqual({ vous: 'A', moi: 'B\n\nAjout', nous: 'C' });
    expect(l.corps).toBe('A\n\nB\n\nAjout\n\nC');
  });

  it('les exemples sont en français et en anglais, neutres et sans crochets imbriqués', () => {
    for (const ex of GUIDE_LETTRE.flatMap(g => [...g.exemples.fr, ...g.exemples.en])) {
      expect(ex.replace(A_COMPLETER, '')).not.toMatch(/[[\]]|·|\(e\)/);
    }
  });
});

describe('copie pour une autre entreprise', () => {
  const source = () => ({ ...lettreVierge(cvExemple(), { entreprise: 'BNP', poste: 'Analyste', offre: OFFRE }), lieuDate: 'Paris, hier', corps: 'Je souhaite rejoindre BNP.' });

  it('repart à zéro pour le destinataire, la date et l’offre, et signale l’ancien nom', () => {
    const s = source(), c = copierLettre(s, ' Orange ');
    expect(c.id).not.toBe(s.id);
    expect(c).toMatchObject({ nom: 'Lettre — Orange', entreprise: 'Orange', destinataire: 'Orange\nService Recrutement', lieuDate: '', offre: '', corps: s.corps });
    expect(entreprisesOubliees(c)).toEqual(['BNP']);
    expect(entreprisesOubliees(s)).toEqual([]);
    c.corps = 'Je souhaite rejoindre Orange.';
    expect(entreprisesOubliees(c)).toEqual([]);
    expect(copierLettre(copierLettre(s, 'Orange'), 'Sopra').anciennesEntreprises).toEqual(['BNP', 'Orange']);
  });

  it('compare des mots entiers et accepte un nouveau nom qui contient l’ancien', () => {
    const c = copierLettre(source(), 'BNP Paribas');
    c.corps = 'Je souhaite rejoindre BNP Paribas.';
    expect(entreprisesOubliees(c)).toEqual([]);
    expect(citeNom('Monsieur Meyer', 'EY')).toBe(false);
    expect(citeNom('rejoindre L’Oréal.', "l’oreal")).toBe(true);
    expect(citeNom('chez C++ (Lab)', 'C++ (Lab)')).toBe(true);
    const l = { ...lettreVierge(cvExemple(), { entreprise: 'EY' }), destinataire: 'Monsieur Meyer', corps: 'Bonjour.' };
    expect(verifierLettre(cvExemple(), l).some(a => a.includes('« EY »'))).toBe(true);
  });
});

describe('adapter à l’offre', () => {
  it('trouve les mots-clés communs, ceux déjà cités, et place les éléments utiles en premier', () => {
    const cv = cvExemple();
    const a = analyserOffreLettre(cv, OFFRE, 'Je connais Power BI.')!;
    expect(a.communs.find(k => k.terme === 'Power BI')?.cite).toBe(true);
    expect(a.communs.some(k => !k.cite)).toBe(true);
    const e = elementsCitables(cv, a);
    expect(e.missions[0].liens).toBeGreaterThan(0);
    const scores = e.missions.map(m => m.liens);
    expect(scores).toEqual([...scores].sort((x, y) => y - x));
    expect(analyserOffreLettre(cv, 'trop court', '')).toBeNull();
    expect(elementsCitables(cv, null).missions.every(m => m.liens === 0)).toBe(true);
  });

  it('une offre sans rapport ne rend aucune mission « utile »', () => {
    const a = analyserOffreLettre(cvExemple(), 'Fleuriste en boutique. Création de bouquets, arrosage des plantes et entretien de la vitrine, accueil chaleureux.', '');
    expect(elementsCitables(cvExemple(), a).missions.every(m => m.liens === 0)).toBe(true);
  });
});

describe('page Lettre', () => {
  let div: HTMLDivElement, racine: Root;
  const avant = useAppStore.getState();
  const lettre = (i = 0) => useAppStore.getState().lettres[i];
  const bouton = (texte: string) => [...div.querySelectorAll('button')].find(b => (b.getAttribute('aria-label') ?? b.textContent ?? '').includes(texte))!;
  const clic = (el: HTMLElement) => act(async () => { el.click(); });

  beforeEach(async () => {
    globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
    localStorage.setItem(CLE_OFFRE, OFFRE);
    const cv = cvExemple();
    const l = { ...lettreVierge(cv, { entreprise: 'ACME', poste: 'Analyste' }), corps: 'Rejoindre ACME.\n\nMoi.\n\nNous.' };
    useAppStore.setState({ cvs: [cv], cvActifId: cv.id, lettres: [l], candidatures: [] });
    div = document.createElement('div');
    document.body.appendChild(div);
    racine = createRoot(div);
    await act(async () => racine.render(<MemoryRouter initialEntries={[`/lettre/${l.id}`]}><Routes><Route path="/lettre/:id?" element={<PageLettre />} /></Routes></MemoryRouter>));
  });
  afterEach(async () => {
    await act(async () => racine.unmount());
    div.remove();
    localStorage.removeItem(CLE_OFFRE);
    useAppStore.setState({ cvs: avant.cvs, cvActifId: avant.cvActifId, lettres: avant.lettres, candidatures: avant.candidatures });
  });

  it('écriture guidée : le texte est réparti, un exemple s’ajoute, puis retour au texte libre', async () => {
    await clic(bouton('Écriture guidée'));
    expect(div.querySelector<HTMLTextAreaElement>('#partie-moi')!.value).toBe('Moi.');
    await clic(bouton(GUIDE_LETTRE[1].exemples.fr[0]));
    expect(lettre().corps).toContain(`Moi. ${GUIDE_LETTRE[1].exemples.fr[0]}`);
    await clic(bouton('Texte libre'));
    expect(div.querySelector('#partie-moi')).toBeNull();
    expect(lettre().corps).toContain('Rejoindre ACME.');
  });

  it('offre : reprise de l’analyseur, choix d’une mission, ajout au texte', async () => {
    await clic(bouton('Adapter la lettre'));
    await clic(bouton('Reprendre l’offre'));
    expect(lettre().offre).toBe(OFFRE);
    expect(div.textContent).toContain('Mots-clés communs avec votre CV');
    const missions = [...div.querySelectorAll('fieldset')].find(f => f.textContent?.startsWith('Missions'))!;
    await clic(missions.querySelector('input')!);
    expect(lettre().missionsChoisies).toHaveLength(1);
    await clic(bouton('Ajouter ces choix'));
    expect(paragraphes(lettre().corps)).toHaveLength(4);
    expect(paragraphes(lettre().corps)[2]).toContain('Lors de mon expérience');
  });

  it('dupliquer ouvre la copie et affiche le rappel, que l’on peut ignorer', async () => {
    await clic(bouton('Dupliquer cette lettre'));
    await act(async () => { useDialogues.getState().dialogue!.repondre('Beta'); });
    expect(useAppStore.getState().lettres).toHaveLength(2);
    expect(div.textContent).toContain('« ACME » est encore dans la lettre');
    await clic(bouton('C’est voulu'));
    expect(div.textContent).not.toContain('« ACME » est encore');
  });
});
