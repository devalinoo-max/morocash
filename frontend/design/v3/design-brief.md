# MoroCash /v3 (identité neuve), brief de design

## Lecture
Commerçants d'Afrique de l'Ouest (vendeuses WhatsApp, boutiquiers, prestataires) qui vendent tous les jours sans savoir ce qu'ils gagnent ; registre chaleur du marché le soir, franc-parler, fierté du travail bien compté.

## Fil rouge
"Les pièces se rangent" : le tas de pièces et de billets en vrac sur l'étal se range tout seul en piles nettes, et les piles deviennent un graphique qui monte. Chaque section passe du vrac au rangé.

## Niveau
cinéma (film au scroll en héros).

## Palette verrouillée
- fond #0F231D (vert bouteille profond), surface #16302A, trait #284A40
- texte #F0E9DA (os), texte 2 #A8B5A9
- accent safran #E3A63A (agir : boutons, liens, chiffres clés), une seule couleur
Défense : le vert du billet et de la feuille de banane, le safran de la lampe à pétrole sur l'étal le soir. Sort du violet "fintech" que tout le monde utilise. Neutres chauds uniquement.

## Typo verrouillée
- Titres : Bricolage Grotesque 800, tracking -0.03em, leading 0.98
- Texte : Bricolage Grotesque 400, 17 px, interlignage 1.6, max 60ch
- Chiffres, prix, étiquettes : JetBrains Mono 500
- Échelle : h1 76/56/40, h2 56/44/34, h3 26, corps 17, petit 14

## Mode d'animation
Mode animation : animé

## Film
- Forme : plan unique, 8 s (google/veo-3.1, 1080p, sans son)
- Chapitres :
  1. Tas de pièces et billets pliés sur un étal en bois, lampe à pétrole | "Tu vends tous les jours." | "Mais est-ce que tu gagnes vraiment ?" | HeroCTA + LoginLink
  2. Gros plan sur le vrac | "Le tas ne dit rien." | "Ventes, crédits, achats : tout est mélangé dans la caisse."
  3. Les pièces glissent et s'empilent en colonnes | "Chaque vente trouve sa place." | "10 secondes pour l'écrire. Le stock suit tout seul." | tags Hors ligne, WhatsApp
  4. Les piles montent en graphique à côté d'un téléphone | "Le soir, tu sais ce qui te reste." | "Pas ce que tu as encaissé. Ce que tu as gagné." (aligné à droite)
- Grammaire visuelle : "warm cinematic macro film, deep bottle-green shadows #0F231D, single saffron #E3A63A oil-lantern key light from the right, worn dark wooden market stall, shallow depth of field, 85mm macro lens, slow continuous dolly forward and slight rise, no cuts, no text"
- Mobile : sujet centré, 720p
- Budget : 32 Mo desktop, 16 Mo mobile

## Plan des sections
1. Film, 4 chapitres (chapitres au scroll)
2. Constat terrain : 4 problèmes (stock, dettes, vendre n'est pas gagner, cahier perdu) (split photo à gauche / liste à filets à droite, la seule fois)
3. Ta journée avec MoroCash : le matin, pendant la journée, le soir (frise horizontale avec icônes générées)
4. Pour ton métier : vendeuse WhatsApp, boutiquier, prestataire (galerie de 3 grands portraits 4:5 décalés en hauteur)
5. Ce qu'ils en disent : 1 citation géante pleine largeur + 2 petites (citation pleine largeur)
6. Tarifs en lignes : Essai / Solo / Business (tableau de prix horizontal, une ligne par formule)
7. Questions franches (accordéon FAQ, 5 questions)
8. "Ce soir, compte ce qui te reste." (bandeau safran plein) + footer avec MOROCASH géant
Labels majuscules : 2 maximum (constat, tarifs).

## Choix combinatoire
- Thème : sombre chaud (vert bouteille), jamais de noir
- Fond : aplat + texture matière (grain fin) + photos étalonnées vert/safran
- Typo : display expressif
- Héros : image plein cadre, texte en bas à gauche
- Composants : liste à filets avec icône, frise horizontale, galerie décalée, citation géante, tarifs en lignes, accordéon
- Deuxième lecture : le mot "MOROCASH" géant, coupé par le bas de l'écran, dans le footer
- Arrondis : carrés (0 px) partout, sauf la capsule NavStart

## Kit visuel
Storyboard ; film ; planche 6 icônes 3x2 (soleil levant = ouverture, panier = vente, carton = stock, bulle = crédit WhatsApp, nuage barré = hors ligne, pièces empilées = bénéfice) ; photo constat : boutiquier qui compte à la lampe (4:5) ; photos métiers 4:5 : vendeuse WhatsApp, boutiquier, couturière ; 3 portraits témoins (1:1) ; OG 1200x630. Logo : celui du client (M + point), recoloré os + safran pour cette page.

## Boutons
- NavStart "Essayer gratuitement" : capsule contour safran, fond qui monte du bas au survol
- LoginLink "Se connecter" : lien texte mono, safran au survol
- HeroCTA "Essayer gratuitement" : bloc safran carré large, texte vert bouteille, flèche qui tourne de 45°
- PlanRowLink "Choisir" (x3) : lien souligné qui se remplit + flèche, la ligne entière cliquable
- FaqToggle : signe + qui tourne en x
- FinalCTA "Essayer gratuitement" : bouton vert bouteille géant sur safran, magnétique
- WhatsAppLink : lien texte mono dans le footer
