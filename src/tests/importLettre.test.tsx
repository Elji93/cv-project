// Import et présentation de la lettre de motivation (contenus entièrement inventés)
import { afterEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { Packer } from 'docx';
import JSZip from 'jszip';
import { cvExemple } from '../data/cvExemple';
import { analyserLettre, cvDeLaLettre, lettreDepuisImport, memeNom } from '../lib/import/analyserLettre';
import { lignesDepuisHtml, lignesDepuisPdf, lignesDepuisTexteLettre, lireFichierLettre } from '../lib/import/lireLettre';
import type { Morceau } from '../lib/import/lirePdf';
import { adresseConnue, lettreVierge, lieuDateAuto, lignesExpediteur } from '../lib/lettre';
import { construireLettreWord } from '../lib/export/exportLettreWord';
import { FeuilleLettre } from '../components/lettre/FeuilleLettre';
import { ModaleImportLettre } from '../components/lettre/ModaleImportLettre';
import { normaliserLettre } from '../store/migrations';
import { useAppStore } from '../store/useAppStore';
import type { LettreMotivation } from '../types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const P1 = 'Votre équipe comptable modernise ses outils, et ce projet correspond à ce que je souhaite faire.';
const P2 = 'Lors de mon stage, j’ai préparé les clôtures. J’ai aussi automatisé un tableau de suivi.';
const POLITESSE = 'Je vous prie d’agréer, Madame, l’expression de mes salutations distinguées.';
const TEXTE = `Lou MODÈLE
12 bis rue des Lilas, 69003 Lyon
Tél. : 06 00 00 00 00
lou@exemple.fr

Société Exemple
Service Recrutement
5 avenue Fictive
69002 Lyon

Lyon, le 3 mars 2025

Objet : Candidature au poste d'assistant comptable

Madame,

${P1}

${P2}

${POLITESSE}

Lou Modèle

PJ : CV`;

describe('lecture d’une lettre', () => {
  it('reconnaît chaque partie ; la signature est reprise du CV, le reste est signalé', () => {
    expect(analyserLettre(lignesDepuisTexteLettre(TEXTE))).toEqual({
      nom: 'Lou MODÈLE', email: 'lou@exemple.fr', telephone: '06 00 00 00 00', adresse: '12 bis rue des Lilas', codePostalVille: '69003 Lyon',
      entreprise: 'Société Exemple', poste: 'assistant comptable', destinataire: 'Société Exemple\nService Recrutement\n5 avenue Fictive\n69002 Lyon',
      lieuDate: 'Lyon, le 3 mars 2025', objet: 'Candidature au poste d\'assistant comptable', appel: 'Madame,', corps: `${P1}\n\n${P2}`,
      politesse: POLITESSE, langue: 'fr', restes: ['PJ : CV'],
    });
  });

  it('sans objet : « Madame Dupont » dans l’adresse n’est pas la formule d’appel', () => {
    const r = analyserLettre(lignesDepuisTexteLettre(`Lou Modèle\nlou@exemple.fr\n\nMadame Dupont\nSociété Exemple\n\nMadame Dupont,\n\n${P1}\n\nCordialement,\nLou Modèle`));
    expect(r).toMatchObject({ destinataire: 'Madame Dupont\nSociété Exemple', entreprise: 'Société Exemple', appel: 'Madame Dupont,', corps: P1, politesse: 'Cordialement,', restes: [] });
  });

  it('sépare l’appel du texte et la politesse de la dernière phrase', () => {
    const r = analyserLettre(lignesDepuisTexteLettre(`Objet : Stage\n\nMadame, Monsieur, ${P1}\n\n${P2} ${POLITESSE}`));
    expect(r).toMatchObject({ objet: 'Stage', appel: 'Madame, Monsieur,', corps: `${P1}\n\n${P2}`, politesse: POLITESSE });
  });

  it('un texte sans objet ni formule est gardé en entier', () => {
    const r = analyserLettre(lignesDepuisTexteLettre(`${P1}\n\n${P2}`));
    expect(r).toMatchObject({ corps: `${P1}\n\n${P2}`, appel: '', objet: '', politesse: '' });
    expect(analyserLettre([]).corps).toBe('');
  });

  it('« cordialement » ou une date au milieu du texte ne coupent pas la lettre', () => {
    const milieu = 'J’ai accueilli les clients cordialement depuis le 3 mars 2024 dans une petite boutique du centre-ville.';
    const r = analyserLettre(lignesDepuisTexteLettre(`Objet : Vente\n\nMadame,\n\n${milieu}\n\n${P1}\n\n${POLITESSE}`));
    expect(r.corps).toBe(`${milieu}\n\n${P1}`);
    expect(r.lieuDate).toBe('');
  });

  it('lettre en anglais', () => {
    const r = analyserLettre(lignesDepuisTexteLettre('Lou Sample\nlou@example.com\n\nSample Ltd\n\n3 March 2025\n\nSubject: Application for the Analyst position\n\nDear Hiring Manager,\n\nI am writing to apply for this position because your team is working on a project that I find very interesting.\n\nYours sincerely,\nLou Sample'));
    expect(r).toMatchObject({ langue: 'en', poste: 'Analyst', entreprise: 'Sample Ltd', lieuDate: '3 March 2025', appel: 'Dear Hiring Manager,', politesse: 'Yours sincerely,', restes: [] });
  });

  it('texte copié d’un PDF : les lignes coupées sont recollées', () => {
    const r = analyserLettre(lignesDepuisTexteLettre('Objet : Vente\n\nMadame,\n\nJe souhaite rejoindre votre équipe pour participer à ce\nprojet de ville, et je dispose d’une expérience en porte-\nà-porte.\nJe suis disponible dès le mois de mai pour commencer.\n\nCordialement'));
    expect(r.corps).toBe('Je souhaite rejoindre votre équipe pour participer à ce projet de ville, et je dispose d’une expérience en porte-à-porte.\n\nJe suis disponible dès le mois de mai pour commencer.');
  });

  it('Word : tabulations, cellules, retours à la ligne et listes', () => {
    const r = analyserLettre(lignesDepuisHtml(`<table><tr><td><p>Lou Modèle</p><p>lou@exemple.fr</p></td><td><p>Société Exemple</p></td></tr></table><p></p><p>Objet : Vente</p><p>Madame,</p><p>${P1}<br />Suite de la phrase.</p><ul><li>Accueil</li><li>Caisse</li></ul><p>Cordialement,</p>`));
    expect(r).toMatchObject({ nom: 'Lou Modèle', entreprise: 'Société Exemple', objet: 'Vente', politesse: 'Cordialement,' });
    expect(r.corps).toContain('– Accueil\n\n– Caisse');
    expect(lignesDepuisHtml('<p>Lou\t\tSociété</p><p>\t\t\tLyon</p>').map(l => [l.texte, l.droite])).toEqual([['Lou', false], ['Société', true], ['Lyon', true]]);
  });

  it('PDF : blocs côte à côte, texte justifié et paragraphes sans ligne vide', () => {
    const m = (texte: string, x: number, y: number, largeur: number): Morceau => ({ texte, x, y, largeur, taille: 11 });
    const r = analyserLettre(lignesDepuisPdf([{ largeur: 595, morceaux: [
      m('Lou Modèle', 57, 780, 60), m('Société Exemple', 340, 780, 85), m('lou@exemple.fr', 57, 765, 80), m('69002 Lyon', 340, 765, 60),
      m('Objet : Vente', 57, 720, 70), m('Madame,', 57, 690, 45),
      m('Je souhaite rejoindre votre équipe afin de', 57, 660, 250), m('participer à ce projet et', 325, 660, 213), // espaces élargies
      m('apprendre ce métier.', 57, 645, 110),
      m('Mon stage m’a appris à accueillir les clients, à tenir la caisse et à ranger', 57, 630, 481), m('les rayons du magasin.', 57, 615, 120),
      m('Cordialement,', 57, 585, 75), m('Lou Modèle', 340, 555, 60),
    ] }]));
    expect(r).toMatchObject({ nom: 'Lou Modèle', destinataire: 'Société Exemple\n69002 Lyon', objet: 'Vente', appel: 'Madame,', politesse: 'Cordialement,', restes: [] });
    expect(r.corps.split('\n\n')).toEqual([
      'Je souhaite rejoindre votre équipe afin de participer à ce projet et apprendre ce métier.',
      'Mon stage m’a appris à accueillir les clients, à tenir la caisse et à ranger les rayons du magasin.',
    ]);
  });

  it('refuse clairement un format inconnu, ancien ou vide', async () => {
    const f = (name: string) => ({ name, text: async () => ' ' }) as unknown as File;
    await expect(lireFichierLettre(f('a.doc'))).rejects.toThrow('Ancien format');
    await expect(lireFichierLettre(f('a.png'))).rejects.toThrow('non pris en charge');
    await expect(lireFichierLettre(f('a.txt'))).rejects.toThrow('Aucun texte');
  });
});

describe('lettre créée et CV relié', () => {
  it('relie la bonne personne, jamais une autre qui aurait le même email', () => {
    const a = cvExemple(), b = cvExemple();
    Object.assign(b.donnees.infosPerso, { prenom: 'Lou', nom: 'Modèle' });
    const r = analyserLettre(lignesDepuisTexteLettre(TEXTE));
    expect(cvDeLaLettre(r, [a, b])?.id).toBe(b.id);
    expect(cvDeLaLettre({ ...r, email: a.donnees.infosPerso.email }, [a])).toBeUndefined();
    expect(memeNom('DE LA TOUR Zoé', 'Zoé de la Tour')).toBe(true);
    expect(memeNom('', '')).toBe(false);
  });

  it('garde l’objet, remet la date en automatique et reconnaît la situation', () => {
    const r = analyserLettre(lignesDepuisTexteLettre(TEXTE));
    expect(lettreDepuisImport(cvExemple(), r)).toMatchObject({ nom: 'Lettre — Société Exemple', objet: r.objet, lieuDate: '', contrat: 'emploi', adresse: '12 bis rue des Lilas' });
    expect(lettreDepuisImport(cvExemple(), { ...r, objet: 'Candidature spontanée en alternance' })).toMatchObject({ contrat: 'alternance', spontanee: true });
    const vide = lettreDepuisImport(cvExemple(), { ...r, entreprise: '', objet: '', appel: '', politesse: '' }, 'ma-lettre');
    expect(vide).toMatchObject({ nom: 'Lettre importée — ma-lettre', objet: '', appel: 'Madame, Monsieur,' });
    expect(vide.politesse).not.toBe('');
  });

  it('l’adresse n’est reprise que pour la même personne', () => {
    const a = cvExemple(), b = cvExemple();
    Object.assign(b.donnees.infosPerso, { prenom: 'Lou', nom: 'Modèle' });
    const l = lettreVierge(a, { adresse: '1 rue A', codePostalVille: '75001 Paris' });
    expect(adresseConnue(a, [l], [a, b])).toEqual({ adresse: '1 rue A', codePostalVille: '75001 Paris' });
    expect(adresseConnue(b, [l], [a, b])).toEqual({ adresse: '', codePostalVille: '' });
  });
});

describe('présentation de la lettre', () => {
  const cv = () => cvExemple();
  const lettre = (c = cv()) => ({ ...lettreVierge(c, { entreprise: 'ACME', poste: 'Comptable', adresse: '12 rue des Lilas', codePostalVille: '69003 Lyon' }), corps: 'Un.\n\nDeux.' });

  it('coordonnées dans l’ordre demandé, sans ce qui est masqué ; ville du CV à défaut', () => {
    const c = cv(), p = c.donnees.infosPerso;
    expect(lignesExpediteur(c, lettre(c))).toEqual(['MARTIN Camille', '12 rue des Lilas', '69003 Lyon', p.telephone, p.email]);
    expect(lieuDateAuto(c, new Date(2026, 10, 30), '69003 Lyon')).toBe('Lyon, le 30 novembre 2026');
    p.masques = ['telephone', 'email', 'ville'];
    expect(lignesExpediteur(c, { adresse: '', codePostalVille: '' })).toEqual(['MARTIN Camille']);
    expect(lieuDateAuto(c, new Date(2026, 10, 30))).toBe('le 30 novembre 2026');
  });

  it('expéditeur, entreprise, date puis objet ; ni titre du CV ni LinkedIn', () => {
    const c = cv(), html = renderToStaticMarkup(<FeuilleLettre cv={c} lettre={lettre(c)} />);
    const ordre = ['lt-exp', '<div>ACME</div>', 'Service Recrutement', 'lt-date', 'lt-objet', 'lt-corps'].map(x => html.indexOf(x));
    expect(ordre.every(i => i >= 0)).toBe(true);
    expect(ordre).toEqual([...ordre].sort((a, b) => a - b));
    expect(html).not.toContain('linkedin');
    expect(html).not.toContain('Transaction Services');
    expect(readFileSync('src/components/lettre/lettre.css', 'utf8')).toMatch(/\.lt-corps p \{[^}]*text-align: justify/);
  });

  it('Word : destinataire et date au même retrait, tous les paragraphes après l’objet justifiés', async () => {
    const c = cv(), l = { ...lettre(c), lieuDate: 'Lyon, test' };
    const xml = await (await JSZip.loadAsync(await Packer.toBuffer(await construireLettreWord(c, l)))).file('word/document.xml')!.async('string');
    const para = (texte: string) => xml.split('<w:p>').find(p => p.includes(texte))!;
    const retrait = (texte: string) => para(texte).match(/w:left="(\d+)"/)?.[1];
    expect(retrait('>ACME<')).toBe('5670');
    expect(retrait('Lyon, test')).toBe('5670');
    expect(retrait('MARTIN Camille')).toBeUndefined();
    for (const t of [l.appel, 'Un.', 'Deux.', l.politesse]) expect(para(t), t).toContain('w:val="both"');
  });

  it('anciennes lettres : seul le destinataire automatique change d’ordre', () => {
    expect(normaliserLettre({ entreprise: 'ACME', destinataire: 'Service Recrutement\nACME' })).toMatchObject({ destinataire: 'ACME\nService Recrutement', adresse: '', codePostalVille: '' });
    expect(normaliserLettre({ entreprise: 'ACME', destinataire: 'Mme X\nACME' }).destinataire).toBe('Mme X\nACME');
  });
});

describe('fenêtre d’import', () => {
  const avant = useAppStore.getState();
  afterEach(() => useAppStore.setState({ cvs: avant.cvs, cvActifId: avant.cvActifId }));

  it('avertit si le CV est celui d’une autre personne, liste ce qui n’est pas repris, puis crée la lettre', async () => {
    const cv = cvExemple(), div = document.createElement('div'), racine = createRoot(div);
    let creee: LettreMotivation | null = null;
    useAppStore.setState({ cvs: [cv], cvActifId: cv.id });
    await act(async () => racine.render(<ModaleImportLettre onFermer={() => {}} onImportee={l => { creee = l; }} />));
    const bouton = (t: string) => [...div.querySelectorAll('button')].find(b => b.textContent?.includes(t))!;
    const zone = div.querySelector('textarea')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(zone, TEXTE);
      zone.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => bouton('Lire le texte').click());
    expect(div.textContent).toContain('La lettre semble écrite par Lou MODÈLE');
    expect(div.textContent).toContain('PJ : CV');
    expect(creee).toBeNull();
    await act(async () => bouton('Créer la lettre').click());
    expect(creee).toMatchObject({ corps: `${P1}\n\n${P2}`, cvId: cv.id });
    await act(async () => racine.unmount());
  });
});
