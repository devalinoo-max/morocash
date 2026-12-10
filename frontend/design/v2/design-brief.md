# MoroCash /v2, brief de design (version 2 : design system MoroCash, sombre + clair)

Remplace le brief précédent de /v2. Inspirations validées par le client : l'ancienne landing
MoroCash (contenu, menu, thème double), Vytrini (héros illustré, cartes métiers, FAQ illustrée,
bloc final illustré), iziSaaS (mots en italique serif, rythme éditorial).

## Lecture
Commerçants d'Afrique de l'Ouest (vendeuses WhatsApp, boutiquiers, prestataires) qui vendent tous
les jours sans savoir ce qu'ils gagnent ; registre chaleureux, clair, fier, zéro jargon.

## Fil rouge
"Le cahier devient lumière" : le film (cahier → téléphone) vit dans un cercle, à côté des étapes
de "Comment ça marche". Le reste de la page est illustré (personnages dessinés, pas de photos),
sauf les portraits des témoignages, gardés à la demande du client.

## Niveau
cinéma léger : film au scroll dans un cercle latéral (pas en fond), illustrations animées au survol.

## Palette verrouillée (verrou de marque du client)
Sombre (défaut)
- fond #0B0B12, fond alterné #101020, surface #15152A, trait #24243A
- texte #F4F3FA, texte 2 #A3A1B8
- accent violet #6B5CF6 (agir) ; sémantique vert #2BD47D (argent gagné uniquement)
Clair
- fond #FFFFFF, fond alterné #F6F5FF, surface #FFFFFF, trait #E7E5F5
- texte #0F1226, texte 2 #5B6080
- accent violet #6B5CF6 ; vert texte #12A866 (sur blanc, contraste AA), vert pastille #2BD47D
Panneau d'illustration : sombre #1B1A33, clair #EFEDFF.
Logo : le M actuel (LogoMark), inchangé.

## Typo verrouillée (celle de la landing actuelle)
- Titres : Plus Jakarta Sans 800, tracking -0.03em, leading 1.05
- Mot mis en avant dans un titre : Playfair Display italique 400 (marque : `.font-serif-em`), en violet,
  souligné à la main sur le héros uniquement
- Texte : Plus Jakarta Sans 400, 17 px, interlignage 1.6, max 62ch
- Chiffres, prix, étiquettes : Space Mono 700
- Échelle : h1 64/52/40, h2 48/40/32, h3 22, corps 17, petit 14

## Mode d'animation
Mode animation : animé (film au scroll dans un cercle, section "Comment ça marche")

## Film
- Le film existant (design/v2/film-source.mp4), lu au scroll dans un cercle de 520 px, collé à droite
  pendant que 4 étapes défilent à gauche :
  1. cahier fermé | "Tu ranges le cahier." | "Plus de pages raturées ni de calculs le soir."
  2. pages qui s'envolent | "Tu notes la vente en 10 secondes." | "Le prix, la quantité, le client. C'est tout."
  3. plans de lumière → téléphone | "Tout se met à jour seul." | "Stock, dettes, caisse : sans rien recopier."
  4. barres vertes | "Le soir, tu vois ton bénéfice." | "Pas ce que tu as encaissé. Ce qui te reste."
- Mobile : cercle 300 px collé en haut, étapes dessous.

## Plan des sections
1. Menu (comme l'ancien MoroCash) : logo, Pour qui, Pourquoi, Comment ça marche, Comparatif, Tarifs,
   bouton thème, Se connecter, Essayer gratuitement
2. Héros (Vytrini) : texte à gauche, illustration vendeuse + téléphone sur un disque à droite
3. Bande pays et moyens de paiement (marquee)
4. Constat : "Ton commerce marche. Mais tu pilotes à l'aveugle." (split illustration / liste à filets)
5. Avant / après : "Avec ton cahier" contre "Avec MoroCash" (2 colonnes contrastées)
6. Comment ça marche (film rond + 4 étapes)
7. Chiffres : 10 s, 3 min, 30 j, 0 (bandeau)
8. Pour qui (bento 1 grande + 2 petites cartes illustrées)
9. Témoignages (rangée défilante de cartes, portraits)
10. Comparatif Cahier / Excel / MoroCash (tableau)
11. Tarifs (colonnes inégales, bascule 1 mois / 12 mois)
12. FAQ (accordéon + illustration)
13. Bloc final illustré + footer

## Choix combinatoire
- Thème : double, sombre par défaut, bouton de bascule (useLandingTheme, préférence gardée)
- Fond : aplats + fond alterné lavande / encre ; pas de halo flou
- Typo : grotesk net + italique serif de marque
- Héros : split, illustration sur disque, mot "gagnes" souligné à la main
- Arrondis : 16 px partout, 28 px pour les grands blocs, pilule pour les boutons du menu seulement

## Kit visuel
Illustrations plates façon "personnages dessinés" (style Vytrini) : héros, constat, 3 métiers, FAQ,
bloc final. Fond détouré (transparent) pour aller sur les deux thèmes.
Gardés : film v2, 3 portraits de témoignages, OG v2.

## Boutons
- NavStart "Essayer gratuitement" : pilule violette, fond qui s'éclaircit, flèche qui glisse
- NavLogin "Se connecter" : lien texte
- ThemeToggle : interrupteur soleil / lune
- HeroCTA "Essayer gratuitement" : bloc violet 56 px, flèche qui glisse, pression 0.98
- HowLink "Voir comment ça marche" : lien souligné qui se remplit
- PeriodToggle "1 mois / 12 mois" : segment à curseur glissant
- PlanButton "Choisir" (x3) : ligne pleine largeur, fond qui monte ; Business en vert
- FinalCTA "Essayer gratuitement" : bouton blanc géant sur violet, magnétique
- WhatsAppLink : lien mono dans le footer

## Héros (étape 3a)
Score : 18/20 (captures design/qa/v2c, clair et sombre, desktop et mobile). Kit d illustrations complet : il-heros, il-constat, il-vendeuse, il-epicier, il-coiffeuse, il-faq, il-final.
