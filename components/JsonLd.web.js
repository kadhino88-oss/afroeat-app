import React from 'react';

/**
 * Données structurées (schema.org) écrites directement dans la page : elles font partie du HTML pré-rendu, donc lisibles
 * sans exécuter de JavaScript. `data` est un objet JSON (jamais du texte saisi par un visiteur).
 */
export default function JsonLd({ data }) {
  return React.createElement('script', {
    type: 'application/ld+json',
    // « < » est échappé pour qu'aucune balise ne puisse refermer le script.
    dangerouslySetInnerHTML: { __html: JSON.stringify(data).replace(/</g, '\\u003c') },
  });
}
