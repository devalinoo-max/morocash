/**
 * Callback des Checkouts (Payment Page) pawaPay. Le paiement passe par un
 * dépôt : on réutilise donc le traitement du callback des dépôts, qui relit
 * le statut chez pawaPay. Sans depositId exploitable, la route répond 400.
 */
export { POST } from '../route';
