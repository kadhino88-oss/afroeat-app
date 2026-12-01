import React from 'react';
import Head from 'expo-router/head';
import { usePathname } from 'expo-router';

const SITE_URL = 'https://afroeat-app.vercel.app';

/** Titre, description et adresse canonique propres à une page (chaque page a son propre aperçu dans les moteurs de recherche). */
export default function PageHead({ title, description }) {
  const pathname = usePathname() || '/';
  const canonical = `${SITE_URL}${pathname === '/' ? '/' : pathname.replace(/\/$/, '')}`;
  return (
    <Head>
      <title>{title}</title>
      {description ? <meta name="description" content={description} /> : null}
      <link rel="canonical" href={canonical} />
      <meta property="og:title" content={title} />
      {description ? <meta property="og:description" content={description} /> : null}
      <meta property="og:url" content={canonical} />
    </Head>
  );
}
