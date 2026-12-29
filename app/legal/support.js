import React from 'react';

import LegalPage from '../../components/LegalPage';

const SECTIONS = [
  {
    heading: 'Besoin d’aide avec AfroEat ?',
    body: [
      'Cette assistance est accessible sans compte. Tu peux nous contacter pour une difficulté de connexion, une question sur une commande, une livraison, un paiement ou un problème technique.',
      'Dans ton message, indique le sujet, ce qui se passe, et si possible le modèle de ton appareil et la version de l’application. Pour une commande existante, une référence de commande suffit.',
    ],
  },
  {
    heading: 'Tu as déjà un compte client',
    body: [
      'Connecte-toi à AfroEat, puis ouvre Profil → Aide et support pour envoyer et suivre une demande privée. Si tu ne peux pas te connecter, utilise l’adresse de contact ci-dessous.',
    ],
  },
  {
    heading: 'Protège tes informations',
    body: [
      'Ne transmets jamais ton mot de passe, tes codes de sécurité, ton numéro de carte bancaire complet ni tes pièces d’identité par e-mail. Les documents nécessaires à une vérification se déposent uniquement dans l’espace sécurisé prévu par l’application.',
    ],
  },
  {
    heading: 'Support in English',
    body: [
      'No account is required to contact us for login, order, delivery or technical issues. Use the email below. Never send passwords, security codes, full card numbers or identity documents by email.',
    ],
  },
];

export default function PublicSupportScreen() {
  return (
    <LegalPage
      title="Assistance AfroEat"
      updated="29 décembre 2026"
      sections={SECTIONS}
      contactEmail="bkentreprise88@gmail.com"
      showSupportLink={false}
    />
  );
}
