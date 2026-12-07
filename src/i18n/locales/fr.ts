export const fr = {
  tabs: { home: 'Accueil', maintenance: 'Entretien', trips: 'Trajets', expenses: 'Dépenses', profile: 'Profil' },
  common: {
    cancel: 'Annuler', save: 'Enregistrer', delete: 'Supprimer', edit: 'Modifier', retry: 'Réessayer',
    close: 'Fermer', confirm: 'Confirmer', loading: 'Chargement…', search: 'Rechercher', done: 'Terminé',
    km: 'km', liters: 'L', consumption: 'L/100 km',
  },
  tagline: 'Votre moto. Votre route. Votre contrôle.',
  states: {
    errorTitle: 'Une erreur est survenue',
    errorBody: 'Impossible de charger les données. Vérifiez votre connexion et réessayez.',
    offlineTitle: 'Vous êtes hors ligne',
    offlineBody: 'Les données déjà chargées restent disponibles. Les modifications nécessitent une connexion.',
  },
  upcoming: {
    maintenance: { title: 'Carnet d’entretien', body: 'Le suivi des vidanges, freins, pneus et rappels arrive dans la prochaine phase.' },
    trips: { title: 'Vos trajets', body: 'L’historique des trajets, les destinations et le suivi GPS optionnel arrivent bientôt.' },
    expenses: { title: 'Vos dépenses', body: 'Graphiques mensuels, répartition par catégorie et historique arrivent bientôt.' },
    home: { title: 'Votre garage est vide', body: 'Le tableau de bord de votre moto apparaîtra ici après l’ajout d’un véhicule.' },
  },
  profile: {
    appearance: 'Apparence', theme: 'Thème', themeSystem: 'Système', themeLight: 'Clair', themeDark: 'Sombre',
    language: 'Langue', preferences: 'Préférences', haptics: 'Retour haptique',
    hapticsHint: 'Vibrations légères lors des interactions', about: 'À propos', version: 'Version',
    designSystem: 'Système de design', designSystemHint: 'Aperçu des composants (développement)',
    rtlNotice: 'Le changement de sens de lecture s’applique après redémarrage de l’application.',
  },
} as const;
