// Écriture guidée de la lettre : questions à se poser et débuts de phrases (à compléter entre crochets).
// Phrases neutres, valables pour une annonce comme pour une candidature spontanée.
import type { LangueCV, PartiesLettre } from '../types';

export interface GuidePartie {
  cle: keyof PartiesLettre;
  titre: string;
  sousTitre: string;
  questions: string[];
  exemples: Record<LangueCV, string[]>;
}

export const GUIDE_LETTRE: GuidePartie[] = [
  {
    cle: 'vous', titre: 'Vous', sousTitre: 'pourquoi cette entreprise',
    questions: ['Qu’est-ce qui vous attire dans cette entreprise ?', 'Quel projet, produit ou valeur retient votre attention ?', 'Quel lien avec le poste ?'],
    exemples: {
      fr: ['Votre projet [nom du projet] m’intéresse particulièrement, car [raison].', 'J’apprécie votre engagement en faveur de [valeur ou cause].', 'Votre activité dans [secteur] correspond à mon projet professionnel : [projet].'],
      en: ['Your project [project name] is of particular interest to me because [reason].', 'I value your commitment to [value or cause].', 'Your work in [sector] matches my career goal: [goal].'],
    },
  },
  {
    cle: 'moi', titre: 'Moi', sousTitre: 'ce que vous savez faire, avec des preuves',
    questions: ['Quelles sont vos deux réalisations les plus proches du poste ?', 'Quel chiffre ou résultat pouvez-vous donner ?', 'À quelle exigence du poste cela répond-il ?'],
    exemples: {
      fr: ['Lors de [expérience ou projet], j’ai [action], ce qui a permis de [résultat chiffré].', 'J’ai appris à [compétence] grâce à [formation, stage ou projet].', 'Cette expérience répond à votre besoin de [exigence du poste].'],
      en: ['During [experience or project], I [action], which led to [result with a figure].', 'I learned to [skill] through [training, internship or project].', 'This experience meets your need for [job requirement].'],
    },
  },
  {
    cle: 'nous', titre: 'Nous', sousTitre: 'ce que vous ferez ensemble',
    questions: ['À quoi voulez-vous contribuer dans l’équipe ?', 'Quand êtes-vous disponible, et pour combien de temps ?', 'Avez-vous proposé un entretien ?'],
    exemples: {
      fr: ['Je souhaite mettre [compétence] au service de [équipe ou projet].', 'Je peux rejoindre votre équipe à partir de [date].', 'Je reste à votre disposition pour un entretien.'],
      en: ['I would like to use my [skill] to support [team or project].', 'I can join your team from [date].', 'I would welcome the chance to talk with you in an interview.'],
    },
  },
];
